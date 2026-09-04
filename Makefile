PNPM := pnpm

.PHONY: help install up down setup db-generate db-migrate db-seed db-studio dev dev-media dev-api dev-web dev-studio dev-admin build lint typecheck format clean

help: ## List available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-15s\033[0m %s\n", $$1, $$2}'

install: ## Install all workspace dependencies
	$(PNPM) install

up: ## Start Postgres + Redis (docker compose)
	docker compose up -d

down: ## Stop Postgres + Redis
	docker compose down

setup: ## First-time setup (env + db generate/migrate/seed)
	@test -f apps/api/.env || cp apps/api/.env.example apps/api/.env
	$(PNPM) db:generate
	$(PNPM) db:migrate
	$(PNPM) db:seed

db-generate: ## Generate Prisma client
	$(PNPM) db:generate

db-migrate: ## Create + apply database migrations
	$(PNPM) db:migrate

db-seed: ## Seed categories + demo creators
	$(PNPM) db:seed

db-studio: ## Open Prisma Studio
	$(PNPM) db:studio

dev: ## Run all apps in parallel
	$(PNPM) dev

dev-media: ## Run media (mediasoup SFU) — http://localhost:3002
	$(PNPM) --filter @friend-live/media dev

dev-api: ## Run API (NestJS) — http://localhost:3001/api/v1
	$(PNPM) --filter @friend-live/api dev

dev-web: ## Run viewer app — http://localhost:5173
	$(PNPM) --filter @friend-live/web dev

dev-studio: ## Run creator studio — http://localhost:5174
	$(PNPM) --filter @friend-live/studio dev

dev-admin: ## Run admin — http://localhost:5175
	$(PNPM) --filter @friend-live/admin dev

build: ## Build all workspace packages
	$(PNPM) build

lint: ## Lint the whole monorepo
	$(PNPM) lint

typecheck: ## Typecheck the whole monorepo
	$(PNPM) typecheck

format: ## Format with Prettier
	$(PNPM) format

clean: ## Remove build output + node_modules
	$(PNPM) -r exec rm -rf dist
	rm -rf node_modules apps/*/node_modules packages/*/node_modules
