for f in *.failures.jsonl; do
  combo=$(basename "$f" .failures.jsonl)
  echo "{\"meta\":{\"file\":\"$combo\"}}" >> all-failures.jsonl
  cat "$f" >> all-failures.jsonl
done
