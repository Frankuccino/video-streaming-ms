# Creates a secure Docker container registry on AWS ECR
resource "aws_ecr_repository" "flixtube_registry" {
  name                 = "flixtube"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true # Automatically scans your Docker images for security vulnerabilities
  }
}

# Automatically prints out your new AWS repository URL
output "registry_url" {
  value = aws_ecr_repository.flixtube_registry.repository_url
}