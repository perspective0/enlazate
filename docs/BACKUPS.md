# Backups y recuperación

Backup diario recomendado:

```bash
mysqldump --single-transaction --routines --triggers enlazate | gzip > /var/backups/enlazate-$(date +%F).sql.gz
```

Conservar copias cifradas fuera del VPS y probar una restauración mensualmente:

```bash
gunzip -c enlazate-2026-01-01.sql.gz | mysql enlazate
```

Las imágenes públicas de `/uploads` viven en la tabla `upload_files`, así que el volcado de la base ya las incluye. Respaldar también `storage/uploads` (archivos privados), sin incluir `.env`. Mantener al menos 7 copias diarias, 4 semanales y 3 mensuales.
