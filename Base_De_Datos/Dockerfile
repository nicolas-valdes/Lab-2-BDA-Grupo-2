FROM postgres:16

# Instalar la extensión pg_cron y PostGIS para PostgreSQL 16
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        postgresql-16-cron \
        postgresql-16-postgis-3 \
        postgresql-16-postgis-3-scripts && \
    rm -rf /var/lib/apt/lists/*