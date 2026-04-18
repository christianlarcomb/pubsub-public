# Usage:
## Arcfac (Archive Factory) | Help
  Note: * indicates the field is required. /* indicates partial required.
  Note: Decryption will perform md5sum checks automatically to ensure good operations.

## Generic:
  -h, --help                   | | Displays this menu.
  -v, --version                | | Displays version of this script.
  -p, --encryption_passphrase  |/*| Encrypts the tar with the specified passphrase.

## Archive (Standard/Encrypted) Mode
  -d, --dir_to_archive         |*| Path to the directory which is to be archived.
  -n, --out_archive_filename   |*| Name to give the created tar (do not specify extension).
  -N, --node_modules_only_mode | | Toggles whether to archive only the app or node_modules.

## Unarchive (Standard/Encrypted) Mode
  -u, --unarchive_mode         |*| Unarchive specified file.
  -f, --file_to_unarchive_path |*| Path to the directory which is to be archived.

## Example Usage:"
  Archiving   | ./arcfac.sh -n <out archive name> -d <dir to encrypt> -p <optional encryption passphrase>
  Unarchiving | echo <encryption passphrase> | ./arcfac.sh -u -f <file to decrypt/unarchive>
