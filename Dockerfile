FROM python:3.13-slim AS application

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# tzdata : l'heure de Paris dans les journaux et sur la page d'état
RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY debridstation ./debridstation

EXPOSE 8080
HEALTHCHECK --interval=1m --timeout=5s --start-period=20s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/sante', timeout=4)"
CMD ["python", "-m", "debridstation"]


# Les tests : docker build --target tests .   (la construction échoue si un test échoue)
FROM application AS tests
COPY requirements-dev.txt pyproject.toml ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY tests ./tests
RUN python -m pytest -q


# L'image finale, celle que publie GitHub (.github/workflows/publier.yml)
FROM application
