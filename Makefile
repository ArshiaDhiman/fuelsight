.DEFAULT_GOAL := help
SHELL := /bin/bash

API_URL ?= http://localhost:3001

.PHONY: help install db-up db-down db-reset db-psql db-logs migrate migrate-gen migrate-revert api web dev trigger

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

install: ## Install all workspace dependencies
	npm install

db-up: ## Start Postgres and wait until healthy
	docker compose up -d db
	@echo "Waiting for Postgres to be healthy..."
	@until [ "$$(docker inspect -f '{{.State.Health.Status}}' fuelsight-db 2>/dev/null)" = "healthy" ]; do \
		printf "."; sleep 1; \
	done; echo " ready."

db-down: ## Stop Postgres (keeps data volume)
	docker compose down

db-reset: ## Drop the data volume, recreate DB, re-run migrations
	docker compose down -v
	$(MAKE) db-up
	$(MAKE) migrate

db-psql: ## Open a psql shell in the DB container
	docker compose exec db psql -U fuelsight fuelsight

db-logs: ## Tail Postgres logs
	docker compose logs -f db

migrate: ## Run pending TypeORM migrations
	npm run migration:run -w apps/api

migrate-gen: ## Generate a migration: make migrate-gen name=InitPriceTables
	npm run migration:generate -w apps/api -- ./src/migrations/$(name)

migrate-revert: ## Revert the last migration
	npm run migration:revert -w apps/api

api: ## Run the NestJS API in watch mode
	npm run dev -w apps/api

web: ## Run the Next.js web app in dev mode
	npm run dev -w apps/web

dev: ## Reminder of how to run the full stack
	@echo "Run in separate terminals:"
	@echo "  make db-up"
	@echo "  make migrate"
	@echo "  make api"
	@echo "  make web"

trigger: ## Trigger a manual ingestion of all series (M5+)
	curl -s -X POST $(API_URL)/api/health/ingestion/trigger -H 'Content-Type: application/json' -d '{}' | cat
