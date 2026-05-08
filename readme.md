#.env file 
# ── Target environment ────────────────────────────────────────────────────────
ENV=local
# ── NopCommerce base URL 
BASE_URL=http://localhost:5000
# ── NopCommerce SQL Server ────────────────────────────────────────────────────
DB_HOST=localhost
DB_PORT=5000
DB_NAME=NopCommerce
DB_USER=sa
DB_PASSWORD=password_sa_user
DB_TEST_PASSWORD=password_test_user
DB_USER_LIMIT=20
# ── Grafana Cloud k6 ──────────────────────────────────────────────────────────
# Set K6_CLOUD=true to stream results live to your Grafana Cloud dashboard.
# Leave false for local-only runs.
K6_CLOUD=false
K6_CLOUD_TOKEN=your-grafana-cloud-k6-api-token-here
K6_CLOUD_PROJECT_ID=cloud_project_id
GOREST_TOKEN=gorest_token
