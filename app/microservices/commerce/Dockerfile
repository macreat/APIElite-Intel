FROM python:3.12-slim

RUN useradd --create-home --uid 1000 elite

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY pyproject.toml .
COPY commerce/ commerce/

RUN mkdir -p /data/uploads && chown -R elite:elite /app /data

USER elite

EXPOSE 9302

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:9302/health', timeout=3)" || exit 1

CMD ["uvicorn", "commerce.main:app", "--host", "0.0.0.0", "--port", "9302"]
