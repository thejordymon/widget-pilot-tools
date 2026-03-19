#!/bin/bash
set -e

echo "Running post-merge setup..."

cd widget-ai
npm install --no-audit --no-fund

echo "Post-merge setup complete."
