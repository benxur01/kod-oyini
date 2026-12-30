# Kuzatuv: bitta skript, faqat Python standart kutubxonasi. docs/server.md, "Kuzatuv".
FROM python:3.14-alpine@sha256:9d944bbbe74e157fd2489f44c5217fdf29c5edde90a11f1a99626570ae0ce193
COPY kuzatuv.py /app/
# /holat/kuzatuv: kuzatuvning o'z xotirasi. /holat/konteyner ga konteynerlar ro'yxatini yozuvchi (root) yozadi
RUN mkdir -p /holat/kuzatuv /holat/konteyner && chown 10003:10003 /holat/kuzatuv
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10003:10003
ENTRYPOINT ["python", "-I", "/app/kuzatuv.py"]
HEALTHCHECK --interval=60s --timeout=10s --start-period=60s CMD ["python", "-I", "/app/kuzatuv.py", "--tirikmi"]
