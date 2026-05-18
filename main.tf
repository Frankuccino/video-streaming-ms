terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "ap-southeast-1" # <--- Your chosen region (Singapore)
}

# 1. Automatic Key Pair (Registers your Mac's SSH public key with AWS)
# 1. Automatic Key Pair (Fixes the tilde path error)
resource "aws_key_pair" "k8s_key" {
  key_name   = "k8s-key"
  public_key = file(pathexpand("~/.ssh/id_rsa.pub")) 
}

# 2. Firewall / Security Group (Opens ports for SSH, HTTP, and k3s API)
resource "aws_security_group" "k8s_cluster" {
  name        = "k8s-cluster"
  description = "Kubernetes cluster security group"

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"] # SSH Access
  }

  ingress {
    from_port   = 6443
    to_port     = 6443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"] # Kubernetes API Access
  }

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"] # HTTP Access
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1" # Allows instance to download k3s from the internet
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# 3. Dynamic Lookup for the Latest Official Ubuntu 24.04 LTS Image in Singapore
data "aws_ami" "ubuntu" {
  most_recent = true
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  owners = ["099720109477"] # Canonical's Official AWS Owner ID
}

# 4. Launch EC2 Instance
resource "aws_instance" "k8s_node" {
  ami                    = data.aws_ami.ubuntu.id # <--- Automatically picks the right ID!
  instance_type          = "t2.micro" 
  key_name               = aws_key_pair.k8s_key.key_name
  vpc_security_group_ids = [aws_security_group.k8s_cluster.id]
  user_data = <<-EOF
              #!/bin/bash
              # 1. Generate a secure token for IMDSv2 (valid for 60 seconds)
              TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60")

              # 2. Use the token to securely pull the public domain name
              PUBLIC_DNS=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-hostname)

              # 3. Install K3s using your automated production-ready certificate flag
              curl -sfL https://get.k3s.io | sh -s - server --tls-san=$PUBLIC_DNS
              EOF

  root_block_device {
    volume_size = 20
  }

  tags = {
    Name = "k8s-node"
  }
}

# Automatically prints out your instance's public IP when deployment finishes!
output "ec2_public_ip" {
  value = aws_instance.k8s_node.public_ip
}

output "ec2_public_dns" {
  value = aws_instance.k8s_node.public_dns
}