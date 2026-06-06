.DEFAULT_GOAL := help
SHELL := /bin/bash

APP_URL ?= http://localhost:3000

.PHONY: help install dev build start trigger

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies
	npm install

dev: ## Run the Next.js app in dev mode (API + UI + scheduler in one process)
	npm run dev

build: ## Production build
	npm run build

start: ## Run the production build
	npm run start

trigger: ## Trigger a manual ingestion of all series
	curl -s -X POST $(APP_URL)/api/health/ingestion/trigger -H 'Content-Type: application/json' -d '{}' | cat
