# Kelid cloud (Render free web service): team server + Telegram bot, data backed up to a private Hugging Face dataset.
FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=Asia/Tehran \
    PYTHONUNBUFFERED=1 \
    QT_QPA_PLATFORM=offscreen

RUN apt-get update && apt-get install -y --no-install-recommends \
      tzdata libegl1 libgl1 libxkbcommon0 libfontconfig1 libdbus-1-3 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 user
ENV HOME=/home/user
WORKDIR /home/user/app

RUN pip install --no-cache-dir PySide6-Essentials pypdf huggingface_hub

COPY --chown=user:user kelid ./kelid
COPY --chown=user:user main.py server.py ./
USER user

CMD ["python", "-m", "kelid.cloud"]
