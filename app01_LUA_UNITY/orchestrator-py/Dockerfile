FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

EXPOSE 8000

ENV DATABASE_URL=postgresql://postgres:postgres@postgres:5432/genrl_gamemaster \
    SIM_SERVICE_URL=http://sim-service-java:8081

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
