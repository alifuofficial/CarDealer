#!/bin/sh

echo "DEBUG: Current user: $(whoami)"
echo "DEBUG: DATABASE_URL is: $DATABASE_URL"

if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL is not set! Using temporary local database."
  export DATABASE_URL="file:/data/sqlite.db"
fi

# Create a timestamped backup of the existing SQLite database before schema sync
DB_PATH="${DATABASE_URL#file:}"
DB_PATH="${DB_PATH%%\?*}"
if [ -f "$DB_PATH" ]; then
  BACKUP_DIR="$(dirname "$DB_PATH")/backups"
  if mkdir -p "$BACKUP_DIR" 2>/dev/null; then
    BACKUP_FILE="$BACKUP_DIR/sqlite-$(date +%Y%m%d-%H%M%S).db"
    echo "Creating database backup at $BACKUP_FILE..."
    if cp "$DB_PATH" "$BACKUP_FILE"; then
      # Keep only the 10 most recent backups
      ls -1t "$BACKUP_DIR"/sqlite-*.db 2>/dev/null | tail -n +11 | while IFS= read -r old_backup; do
        rm -f "$old_backup"
      done
    else
      echo "WARNING: Failed to copy database backup, proceeding cautiously..."
    fi
  else
    echo "WARNING: Could not create backup directory $BACKUP_DIR."
  fi
fi

if command -v prisma >/dev/null 2>&1; then
  PRISMA_CMD="prisma"
else
  PRISMA_CMD="npx prisma"
fi

echo "Running safe database schema sync (data-loss changes are blocked)..."
if ! $PRISMA_CMD db push --skip-generate; then
  echo "ERROR: Database schema sync failed or would cause data loss. Aborting startup to protect data."
  exit 1
fi

echo "Seeding initial data..."
if [ -f "prisma/seed.js" ]; then
  node prisma/seed.js || echo "WARNING: Seeding failed, continuing anyway..."
else
  echo "WARNING: prisma/seed.js not found, skipping seed."
fi

# Start the application
echo "Starting the application on port ${PORT:-3000}..."
exec node server.js
