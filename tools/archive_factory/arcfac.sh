#!/bin/bash

# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.
#
# Description: This script archives/unarchives... archives.
#              Encrypted or otherwise.
# Version:     1.0.0 (codename: candy)
#
# Revision History:
## ------------------------------------------------------
## date       id      name       summary of change
## ------------------------------------------------------
## 25-01-22   0       Chris L.   Mass refactor to be
##                               much more well rounded
##                               which includes more
##                               features.
## ------------------------------------------------------
## 23-05-27   0       Chris L.   Init.
## ------------------------------------------------------
#
# Usage:
## OPEN THE README.md FOR USAGE

# GLOBAL FUNCTIONS
function essentialEnvironmentVariables () {
  # Flag definitions
  ## archive
  str_dir_to_archive=""
  str_out_archive_filename=""
  str_encryption_passphrase=""
  ### optional
  bool_node_modules_only=false

  ## unarchive
  bool_unarchive_mode=false
  str_file_to_unarchive_path=""
}
function parseScriptFlags () {
  # Process flags accordingly
  OPTS="hvd:n:Np:uf:"
  while getopts "${OPTS}" char; do
    case "${char}" in
      # Meta
      h)
        echo ""
        echo "Arcfac (Archive Factory) | Help"
        echo ""
        echo "Note: * indicates the field is required. /* indicates partial required."
        echo "Note: Decryption will perform md5sum checks automatically to ensure good operations."
        echo ""
        echo " Generic:"
        echo "  -h, --help                   | | Displays this menu."
        echo "  -v, --version                | | Displays version of this script."
        echo "  -p, --encryption_passphrase  |/*| Encrypts the tar with the specified passphrase."
        echo ""
        echo " Archive (Standard/Encrypted) Mode"
        echo "  -d, --dir_to_archive         |*| Path to the directory which is to be archived."
        echo "  -n, --out_archive_filename   |*| Name to give the created tar (do not specify extension)."
        echo "  -N, --node_modules_only_mode | | Toggles whether to archive only the app or node_modules."
        echo ""
        echo " Unarchive (Standard/Encrypted) Mode"
        echo "  -u, --unarchive_mode         |*| Unarchive specified file."
        echo "  -f, --file_to_unarchive_path |*| Path to the directory which is to be archived."
        echo ""
        echo " Example Usage:"
        echo "  Archiving   | './arcfac.sh -n <out archive name> -d <dir to encrypt> -p <optional encryption passphrase>'"
        echo "  Unarchiving | 'echo <encryption passphrase> | ./arcfac.sh -u -f <file to decrypt/unarchive>'"
        echo ""
        exit 0
        ;;
      v)
        echo "Arcfac (Archive Factory)"
        echo "Version: 1.0.0"
        exit 0
        ;;
      # Configuration
      d) str_dir_to_archive="${OPTARG}" ;;
      n) str_out_archive_filename="${OPTARG}" ;;
      N) bool_node_modules_only=true ;;
      p) str_encryption_passphrase="${OPTARG}" ;;
      u) bool_unarchive_mode=true ;;
      f) str_file_to_unarchive_path="${OPTARG}" ;;
      *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
  done
}
function preventEncryptionPassphraseUnpopulated () {
  # 1. Already set via flag - assume user override, warn and exit
  if [ -n "${str_encryption_passphrase}" ]; then
    echo "  | WARNING: Passphrase provided via flag. This is UNSAFE!"
    echo "  | Prefer using a CI secret env var or stdin piping instead"
    return
  fi

  # 2. CI/CD secret environment variable
  if [ -n "${CICD_APP_ARCHIVE_KEY}" ]; then
    echo "  | INFO: CICD_APP_ARCHIVE_KEY env var is available - using it."
    str_encryption_passphrase="${CICD_APP_ARCHIVE_KEY}"
    return
  fi

  # 3. Attempt to read from stdin (pipe or redirected input)
  # Only read from stdin if it's NOT a terminal (i.e., data is piped in)
  if [ ! -t 0 ]; then
    if read -r str_encryption_passphrase; then
      echo "  | INFO: Encryption key was provided via stdin pipe"
    fi
    # Normalize CRLF endings (Windows/CI artifacts)
    str_encryption_passphrase="${str_encryption_passphrase%$'\r'}"
  fi

  # 4. Last-ditch: prompt interactively if stdin is a terminal
  if [ -z "${str_encryption_passphrase}" ]; then
    if [ -t 0 ]; then
      echo "  | Please enter an encryption key to encrypt the specified file:"
      read -s str_encryption_passphrase
      echo
      str_encryption_passphrase="${str_encryption_passphrase%$'\r'}"
    else
      echo "  | ERROR: Encryption passphrase not provided and could not be read from stdin"
      echo "  | Provide it via CICD_APP_ARCHIVE_KEY or stdin piping"
      exit 1
    fi
  fi

  # Final validation
  if [ -z "${str_encryption_passphrase}" ]; then
    echo "  | ERROR: Encryption passphrase is empty"
    exit 1
  fi
}

# App:     ArchiveApp
# Summary: Use this to archive, and optionally encrypt said archive, the entire pubsub application.
function ArchiveApp () {
  # FUNC DEFS
  function preventInvalidOrMissingFlags () {
    if [ -z "${str_out_archive_filename}" ]; then
      echo "  | Error: Missing required 'out_archive_filename' (-n) flag for archive mode"
      exit 1
    fi
    if [ -z "${str_dir_to_archive}" ]; then
      echo "  | Error: Missing required 'dir_to_archive' (-d) flag for archive mode."
      exit 1
    fi
    # Encryption passphrase guarantee is further along
  }
  function createRepoTar () {
    # portable tar command setup
    function UNIV_TAR_CMD () {
      case "$(uname -s)" in
        # Mac
        Darwin)
          if command -v gtar &> /dev/null; then
            echo "gtar"
          else
            echo "Error: gtar (GNU tar) not found on macOS. Install it via Homebrew." >&2
            exit 1
          fi
          ;;
        # Linux
        *)
          echo "tar"
          ;;
      esac
    }

    # Prevent further processing if node_modules (only) mode
    [ "${bool_node_modules_only}" = true ] && return

    # Default ignores list
    TAR_IGNORE=(
      "*/node_modules"
      "*/.pnp"
      "*/.pnp.js"
      "*/docs/*"
      "*/coverage"
      "*/build"
      "*/.vscode"
      "*/.idea"
      "*.htpasswd"
      "*/src/config.js"
      "*/.DS_Store"
      "*/.env"
      "*/.env.local"
      "*/.env.development.local"
      "*/.env.test.local"
      "*/.env.production.local"
      "*/npm-debug.log"
      "*/yarn-debug.log"
      "*/yarn-error.log"
      "*/package-lock.json"
      "*/.bin"
      "*/z"
      "*\.tar\.gz"
      "*\.tar"
      "*/archives"
      "*/unarchives"
      "*/.*\.keyfile"
      "*/_certs_"
      "*/.*\.key"
      "*/.*\.crt"
      "*/.*\.crs"
      "*/.*\.pem"
      "*/.*\.ext"
    )

    # Convert array to include --exclude=<file_path>
    for i in "${!TAR_IGNORE[@]}"; do TAR_IGNORE[$i]="--exclude='${TAR_IGNORE[$i]}'"; done

    # Prepping output dir
    outDir="./out/archives/${str_out_archive_filename}"
    mkdir -p ${outDir}

    # Define the command to run
    # realPath=$(realpath "${str_dir_to_archive}")
    cmd="$(UNIV_TAR_CMD) ${TAR_IGNORE[@]} -czf ${outDir}/${str_out_archive_filename}.tar.gz ${str_dir_to_archive}"

    # User output
    echo "  | Creating archive of pubsub..."
    # echo "${cmd}"

    # Execute cmd
    eval ${cmd} > /dev/null 2>&1
  }
  function createNodeModulesTar () {
    # Prevent further processing if not processing node_modules
    [ "${bool_node_modules_only}" = false ] && return

    # Prepping output dir
    outDir="./out/archives/${str_out_archive_filename}"
    mkdir -p ${outDir}
    
    # Define the command to run
    cmd="find $(realpath ${str_dir_to_archive}) -type d -name \"node_modules\" -print0 | tar --null -czf \"${outDir}/${str_out_archive_filename}.tar.gz\" --files-from -"

    # User output
    echo "  | Creating archive of pubsub node_module(s) directories..."
    # echo "${cmd}"

    # Execute cmd
    eval ${cmd}
  }
  function generateEncryptedFile () {
    # Locals
    local tarOut="./out/archives/${str_out_archive_filename}"
    local tarOut=$(realpath ${tarOut})
    local tarFilename="${str_out_archive_filename}.tar.gz"
    local encFilename="${str_out_archive_filename}.tar.gz.gpg"
    local tarPath="${tarOut}/${tarFilename}"
    local outDir="./out/archives/${str_out_archive_filename}"
    local outDir=$(realpath ${outDir})
    local remPath="${outDir}/${tarFilename}"
    local outPath="${outDir}/${encFilename}"

    # User output
    echo "  | Generating encrypted tar given provided passphrase..."

    # Defining encryption cmd
    echo ${str_encryption_passphrase} | gpg --output ${outPath} --batch --yes --passphrase-fd 0 --no-symkey-cache -c ${tarPath}
    stat=$?

    # Ensure nominal status of encryption
    if [[ "${stat}" != 0 ]]; then
      echo "  | Something went wrong attempting to encrypt the generated tar."
      exit 1
    fi
  }
  function fileGenerationChecks () {
    # Refering the newly created tar
    local tarOut="./out/archives/${str_out_archive_filename}"
    local tarOut=$(realpath ${tarOut})

    # Was Tar created successfully?
    if [ ! -f "${tarOut}/${str_out_archive_filename}.tar.gz" ]; then
      echo "  | Something went wrong creating the compressed tar file... Exiting."
      exit 1
    fi

    # Prevent further processing if only processing node_modules - encryption checks not required
    [ -z "${str_encryption_passphrase}" ] && return

    # Was Encrypted Tar created successfully?
    if [ ! -f "${tarOut}/${str_out_archive_filename}.tar.gz.gpg" ]; then
      echo "  | Something went wrong creating the encrypted tar file... Exiting."
      exit 1
    fi
  }
  function generateMD5Sums () {
    # Refering the newly created tar
    local sumOut="./out/archives/${str_out_archive_filename}"

    # MD5Sum for Tar
    echo "  | Creating MD5SUM hash file for future reference..."
    md5sum "${sumOut}/${str_out_archive_filename}.tar.gz" > "${sumOut}/${str_out_archive_filename}.tar.gz.md5sum"

    # Encrypted passphrase was not specified - skip further processing
    [ -z "${str_encryption_passphrase}" ] && return

    # MD5Sum for Encrypted Tar
    echo "  | Creating one last MD5SUM hash for gpg output..."
    md5sum "${sumOut}/${str_out_archive_filename}.tar.gz.gpg" > "${sumOut}/${str_out_archive_filename}.tar.gz.gpg.md5sum"
  }
  function purgeMootFiles () {
    # Refering the newly created tar
    local tarOut="./out/archives/${str_out_archive_filename}"
    local tarOut=$(realpath ${tarOut})

    # encryption passphrase not specified - skipping
    [ -z "${str_encryption_passphrase}" ] && return

    # Removing unsecure tar as secure encrypted file was generated
    echo "  | Secure file generated - removing unsecure tar."
    rm "${tarOut}/${str_out_archive_filename}.tar.gz"
  }
  function completeMessage () {
    echo "  > Done!"
    echo "  | Output can be located at: ./out/archives/${str_out_archive_filename}/*"

    # echo "Arcfac v1.0.0 (candy)"
    # echo "   /~~~~~~~~~~~~~~~~~~\   "
    # echo " \/   Arcfac (candy)   \/ "
    # echo " /\     0 calories!    /\ "
    # echo "   \~~~~~~~~~~~~~~~~~~/   "
    # echo ""
    # echo "Archive generation was a dashing success!"
    # echo "All things archive can be found within the generated hidden './out/archives/${str_out_archive_filename}/*' directory! "
  }

  # FUNC CALLS
  # Prevention
  preventInvalidOrMissingFlags "$@"
  preventEncryptionPassphraseUnpopulated "$@"

  # Processing
  createRepoTar "$@"
  createNodeModulesTar "$@"
  generateEncryptedFile "$@"

  # Validation
  fileGenerationChecks "$@"

  # Verification
  generateMD5Sums "$@"

  # Finishing calls
  purgeMootFiles "$@"
  completeMessage "$@"
}

# App:     UnarchiveApp
# Summary: Use this to unarchive a tar either encrypted or not.
function UnarchiveApp () {
  # FUNC DEFS
  ## Prevention
  function preventInvalidOrMissingFlags () {
    if [ -z "${str_file_to_unarchive_path}" ]; then
      echo "  | Error: Missing required 'str_file_to_unarchive_path' flag for archive mode."
      exit 1
    fi
  }
  function preventInvalidFileExtension () {
    # Locals
    local isEncryptedZippedTar=$([[ ${str_file_to_unarchive_path} == *.tar.gz.gpg ]] && echo true || echo false)

    # Check if valid extension ".tar.gz.gpg"
    if [[ ${isEncryptedZippedTar} == false ]]; then
      echo "  | Specified file to unarchive has invalid file extension."
      echo "  | Expected '*.tar.gz.gpg'"
      exit 1
    fi
  }
  ## Processing
  function decryptFile () {
    # Locals
    local filename="$(basename ${str_file_to_unarchive_path})"
    # Note: Our encrypted archives should ONLY be .tar.gz.gpg
    local filenameWoutExt="${filename%%.tar.gz.gpg}"
    local outDir="./out/unarchives/${filenameWoutExt}"
    local outFilename="${filenameWoutExt}.tar.gz"

    # Create the output dir if it does not exist
    mkdir -p ${outDir}
    # Update outDir
    outDir="$(realpath ${outDir})"

    # Performing the decryption
    echo "${str_encryption_passphrase}" | gpg --decrypt --batch --yes --output "${outDir}/${outFilename}" --no-symkey-cache --passphrase-fd 0 "${str_file_to_unarchive_path}" > /dev/null 2>&1
    exec_stat=$?

    # Check for failure of decryption
    if [[ ${exec_stat} != 0 ]]; then
      echo "  | Failed to decrypt the specified file. Exiting..."
      exit 1
    fi

    echo "  | Decrypting specified file was a success!"
  }
  function unarchiveFile () {
    # Locals
    local filename="$(basename ${str_file_to_unarchive_path})"
    local filenameWoutExt="${filename%%.tar.gz.gpg}"
    local outDir="./out/unarchives/${filenameWoutExt}"
    local outFilename="${filenameWoutExt}.tar.gz"

    # Create the output dir if it does not exist
    ## the un-tarred file will end-up here
    mkdir -p ${outDir}

    # Update outDir
    outDir="$(realpath ${outDir})"

    # Perform extraction to out dir
    echo "  | Unarchiving decrypted tar file..."
    tar -xzf "${outDir}/${filenameWoutExt}.tar.gz" -C "${outDir}"
    stat=$?

    # Preventing further processing on bad untar
    if [[ ${stat} != 0 ]]; then
      echo "  | Something went wrong untarring the specified file. Cleaning up then exiting..."
      exit 1
    fi

    echo "  | Unarchiving done!"
  }
  ## Validation
  function checkValidFileHash () {
    # Locals
    ## Generic defns
    local filename="$(basename ${str_file_to_unarchive_path})"
    local filenameWoutExt="${filename%%.tar.gz.gpg}"
    local archivesDir="./out/archives/${filenameWoutExt}"
    local unarchivesDir="./out/unarchives/${filenameWoutExt}"

    # Things to compare
    local tarToMd5sumCheck="${unarchivesDir}/${filenameWoutExt}.tar.gz"
    local md5sumFileOfInterest="${archivesDir}/${filenameWoutExt}.tar.gz.md5sum"

    # Is there a valid md5sum file? If so, check against it.
    if [ -f "${md5sumFileOfInterest}" ]; then
      local md5_prev_hash=$(cat    ${md5sumFileOfInterest} | cut -d ' ' -f 1)
      local md5_curr_hash=$(md5sum ${tarToMd5sumCheck}     | cut -d ' ' -f 1)

      # Provide a warning if the hash is mismatching.
      if [[ "${md5_prev_hash}" == "${md5_curr_hash}" ]]; then
        echo "  | Decrypted tar file's hash matches md5sum file! File is in good shape!"
      else
        echo "  | WARNING: The hash of the extracted file does not match the md5sum file present in same dir of specified tar."
      fi
    fi

    echo "  | MD5Sum hash check complete!"
  }
  ## Cleanup
  function removeMootFiles () {
    # Locals
    local filename="$(basename ${str_file_to_unarchive_path})"
    local filenameWoutExt="${filename%%.tar.gz.gpg}"
    local outDir="./out/unarchives/${filenameWoutExt}"

    # User output
    echo "  | Removing decrypted tar - no longer needed..."

    # If decrypt was required - remove decrypted tar as it is moot to retain
    rm "${outDir}/${filenameWoutExt}.tar.gz"
  }
  function completeMessage () {
    echo "  > Done!"
    echo "  | Output can be located at: ./out/unarchives/${str_out_archive_filename}/*"
  }

  # FUNC CALLS
  # Prevention
  preventInvalidOrMissingFlags "$@"
  preventEncryptionPassphraseUnpopulated "$@"
  preventInvalidFileExtension "$@"

  # Processing
  decryptFile "$@"
  unarchiveFile "$@"

  # Validation checks
  checkValidFileHash "$@"

  # Wrapping up
  removeMootFiles "$@"
  completeMessage "$@"
}

# Application Main Function Definition
function main () {
  # Defining then setting env vars
  essentialEnvironmentVariables "$@"
  parseScriptFlags "$@"

  # Leverage app given inputs
  if [[ "${bool_unarchive_mode}" == false ]]; then
    echo "  | Launching ArchiveApp"
    ArchiveApp "$@"
  else
    echo "  | Launching UnarchiveApp"
    UnarchiveApp "$@"
  fi
}

# Run the script
main "$@"