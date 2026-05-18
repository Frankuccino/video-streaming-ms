resource "aws_key_pair" "k8s_key" {
  key_name   = "k8s_key"
  public_key = file(pathexpand("~/.ssh/k8s_key.pub"))
}

resource "aws_instance" "k8s_node" {
  ami           = "ami-060e277c0d4cce553" # Ubuntu LTS in Singapore
  instance_type = "t3.micro"               # <-- UPGRADED TO FREE TIER (1vCPU, 1GB RAM)
  key_name      = aws_key_pair.k8s_key.key_name

  vpc_security_group_ids = [aws_security_group.k8s_sg.id]

  # IMDSv2 Security Hardening
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

# Automated K3s installation optimized for a 1GB Free Tier machine
  user_data = <<-EOF
              #!/bin/bash
              # 1. Grab a secure IMDSv2 token
              TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
              
              # 2. Safely get our public DNS from AWS metadata
              PUBLIC_DNS=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-hostname)
              
              # 3. Pass it to K3s while keeping our Free Tier RAM optimizations active
              curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--tls-san $PUBLIC_DNS --disable traefik --disable metrics-server" sh -
              EOF

  # Explicitly specify a Free Tier safe storage block size (up to 30GB is free)
  root_block_device {
    volume_size = 20 # 20GB general purpose SSD
    volume_type = "gp3"
  }

  tags = {
    Name = "flixtube-k8s-free-node"
  }
}

output "ec2_public_dns" {
  value       = aws_instance.k8s_node.public_dns
  description = "The public secure DNS of our K3s control plane"
}