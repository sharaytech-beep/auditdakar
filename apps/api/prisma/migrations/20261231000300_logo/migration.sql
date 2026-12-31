-- Logo du cabinet : clé du fichier dans le stockage des pièces (jamais d’accès public).
ALTER TABLE cabinets ADD COLUMN logo_key text;
