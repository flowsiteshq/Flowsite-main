FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir flask==3.1.2
COPY . .
ENV PORT=8080 PYTHONUNBUFFERED=1
CMD ["python","app.py"]
