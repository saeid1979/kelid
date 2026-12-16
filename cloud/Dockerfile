FROM python:3.12-slim

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=Asia/Tehran \
    PYTHONUNBUFFERED=1 \
    QT_QPA_PLATFORM=offscreen

RUN apt-get update && apt-get install -y --no-install-recommends \
      git tzdata libegl1 libgl1 libxkbcommon0 libfontconfig1 libdbus-1-3 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
WORKDIR /home/user/app

RUN pip install --no-cache-dir PySide6-Essentials pypdf huggingface_hub

# Every rebuild fetches the newest Kelid code from GitHub (this line changes whenever the repo changes, so the cache is skipped).
ADD https://api.github.com/repos/saeid1979/kelid/git/refs/heads/main /tmp/kelid-version.json
RUN git clone --depth 1 https://github.com/saeid1979/kelid.git .

EXPOSE 7860
CMD ["python", "-m", "kelid.cloud"]
