FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY factory factory
COPY leads.txt .
CMD ["gunicorn", "--bind", "0.0.0.0:10000", "factory.web:app"]
