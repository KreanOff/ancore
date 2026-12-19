# syntax=docker/dockerfile:1
FROM node:24.22.0-bookworm-slim AS frontend
RUN npm install --global pnpm@11.25.0
WORKDIR /build
COPY frontend/app/package.json frontend/app/pnpm-lock.yaml frontend/app/pnpm-workspace.yaml ./frontend/app/
COPY frontend/board/package.json frontend/board/pnpm-lock.yaml frontend/board/pnpm-workspace.yaml ./frontend/board/
RUN pnpm --dir frontend/app install --frozen-lockfile && pnpm --dir frontend/board install --frozen-lockfile
COPY frontend ./frontend
COPY backend/core/translations ./backend/core/translations
RUN pnpm --dir frontend/app build && pnpm --dir frontend/board build

FROM python:3.14.8-slim-bookworm AS python-runtime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt ./requirements.txt
COPY deploy/backend/requirements.txt ./deploy/backend/requirements.txt
RUN pip install --no-cache-dir -r deploy/backend/requirements.txt \
    && groupadd --gid 10001 ancore && useradd --uid 10001 --gid ancore --no-create-home ancore

FROM python-runtime AS backend
ENV PYTHONPATH=/app/backend DJANGO_SETTINGS_MODULE=ancore.settings TMPDIR=/data/tmp
COPY backend ./backend
COPY manage.py ./manage.py
COPY static ./static
COPY --from=frontend /build/static/frontend ./static/frontend
COPY --from=frontend /build/static/vendor/board ./static/vendor/board
COPY deploy/backend/entrypoint.sh deploy/backend/gunicorn.conf.py ./deploy/backend/
# Older installers checked out sources with umask 077. Normalize only image
# sources, keeping them root-owned and read-only for the runtime user.
RUN chmod -R a=rX,u+w /app \
    && mkdir -p /data/tmp /app/staticfiles \
    && chown -R ancore:ancore /data /app/staticfiles && chmod 750 /data/*
USER 10001:10001
ENTRYPOINT ["/bin/sh", "/app/deploy/backend/entrypoint.sh"]
CMD ["gunicorn", "--config", "/app/deploy/backend/gunicorn.conf.py", "ancore.wsgi:application"]

FROM python-runtime AS storage
COPY --chmod=0644 deploy/storage/file_service.py ./file_service.py
COPY --chmod=0644 deploy/backend/gunicorn.conf.py ./gunicorn.conf.py
RUN mkdir -p /data/private /data/media \
    && chown ancore:ancore /data/private /data/media \
    && chmod 750 /data/private /data/media
USER 10001:10001
CMD ["gunicorn", "--config", "/app/gunicorn.conf.py", "file_service:application"]

FROM nginx:1.30.6-alpine AS web
RUN addgroup -g 10001 ancore && addgroup nginx ancore && rm /etc/nginx/conf.d/default.conf
# Leave Nginx variables (e.g. $http_host) untouched by the image entrypoint.
ENV DJANGO_PORT=8000 ONLYOFFICE_CALLBACK_PORT=8081 \
    NGINX_ENVSUBST_FILTER='^(DJANGO_PORT|ONLYOFFICE_CALLBACK_PORT)$'
COPY --chmod=0644 deploy/web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --chmod=0644 deploy/web/errors/* /usr/share/nginx/html/ancore-errors/
COPY --chmod=0644 static/css/base/variables.css static/css/base/fonts.css /usr/share/nginx/html/ancore-error-assets/css/base/
COPY --chmod=0644 static/css/components/http-error.css static/css/components/buttons.css /usr/share/nginx/html/ancore-error-assets/css/components/
COPY --chmod=0644 static/img/logo.png /usr/share/nginx/html/ancore-error-assets/img/
COPY --chmod=0644 static/img/marathon/controls/arrow-left.svg /usr/share/nginx/html/ancore-error-assets/img/marathon/controls/
COPY --chmod=0644 static/vendor/funnel/*.woff2 static/vendor/funnel/OFL.txt /usr/share/nginx/html/ancore-error-assets/vendor/funnel/

FROM postgres:17-alpine AS database
COPY --chmod=0755 deploy/postgres/init.sh /docker-entrypoint-initdb.d/10-ancore.sh
