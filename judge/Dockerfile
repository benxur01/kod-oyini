# O'quvchi kodi ishlaydigan image. Ichida faqat Python va ikki kichik skript, maxfiy narsa yo'q.
FROM python:3.14-alpine@sha256:9d944bbbe74e157fd2489f44c5217fdf29c5edde90a11f1a99626570ae0ce193 AS sandbox
RUN rm -rf /usr/local/lib/python3.14/site-packages/* /usr/local/lib/python3.14/ensurepip /usr/local/bin/pip* \
    && find / -xdev -perm /6000 -type f -exec chmod a-s {} + \
    # Rasmiy image'da .pyc yo'q: har test standart kutubxonani qaytadan kompilyatsiya qilmasin.
    && python -m compileall -q --invalidation-mode unchecked-hash /usr/local/lib/python3.14 \
    && mkdir /work
COPY sandbox/ /opt/judge/
USER 10001:10001
WORKDIR /
ENTRYPOINT ["python", "-I", "-B", "/opt/judge/runner.py"]

# Navbatdan ish oladigan xizmat.
FROM python:3.14-alpine@sha256:9d944bbbe74e157fd2489f44c5217fdf29c5edde90a11f1a99626570ae0ce193 AS worker
COPY requirements.txt /tmp/
RUN pip install --no-cache-dir --require-hashes -r /tmp/requirements.txt && rm /tmp/requirements.txt
COPY worker/ /app/worker/
USER 10002:10002
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENTRYPOINT ["python", "-m", "worker"]
