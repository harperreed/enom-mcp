#!/bin/bash
# Enom MCP Server Local Setup Script
# Sets up development environment for local MCP server usage

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[0;33m'
NC='\033[0m'

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

main() {
    log_info "Setting up Enom MCP Server for local development..."
    
    cd "$PROJECT_DIR"
    
    # Check if .env exists
    if [[ ! -f ".env" ]]; then
        log_warning ".env file not found. Creating from template..."
        cp .env.example .env
        log_warning "Please edit .env file with your Enom credentials before running the server"
    fi
    
    # Install dependencies
    log_info "Installing dependencies..."
    npm install
    
    # Build the project
    log_info "Building TypeScript..."
    npm run build
    
    # Run tests
    log_info "Running tests..."
    npm test
    
    log_success "Setup complete!"
    echo ""
    echo "Next steps:"
    echo "1. Edit .env file with your Enom credentials"
    echo "2. Run the server: npm start"
    echo "3. Or run in development mode: npm run dev"
    echo ""
    echo "The MCP server will communicate via stdio for use with Claude or other AI assistants."
}

main "$@"