#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
dest="$PWD/docs/voice-assets/v1"
model="$dest/models/Xenova/whisper-tiny"
revision=5332fcc35e32a33b86612b9a57a89be7906102b1
mkdir -p "$dest/runtime" "$model/onnx"
(cd "$work"; npm pack --silent --ignore-scripts @huggingface/transformers@3.7.6 >tarname; tar xf "$(cat tarname)")
for f in transformers.min.js ort-wasm-simd-threaded.jsep.mjs ort-wasm-simd-threaded.jsep.wasm; do
  cp "$work/package/dist/$f" "$dest/runtime/$f"
done
cp "$work/package/LICENSE" "$dest/runtime/TRANSFORMERS-LICENSE.txt"
# The ONNX runtime is bundled in the pinned upstream distribution.
curl -fLsS --retry 3 --max-time 120 https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/LICENSE -o "$dest/runtime/ONNX-RUNTIME-LICENSE.txt"
for f in config.json generation_config.json tokenizer.json tokenizer_config.json preprocessor_config.json special_tokens_map.json added_tokens.json normalizer.json onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx; do
  echo "Fetching pinned model: $f"
  curl -fLsS --retry 3 --max-time 300 "https://huggingface.co/Xenova/whisper-tiny/resolve/$revision/$f" -o "$model/$f"
done
curl -fLsS --retry 3 "https://huggingface.co/Xenova/whisper-tiny/resolve/$revision/README.md" -o "$model/README.md"
cp "$work/package/LICENSE" "$model/LICENSE.txt"
python3 - "$dest" "$revision" <<'PY'
import hashlib,json,pathlib,sys
base=pathlib.Path(sys.argv[1]); files=[]
for f in sorted(base.rglob('*')):
    if not f.is_file() or f.name=='manifest.json' or f.suffix in ('.txt','.md'): continue
    data=f.read_bytes()
    if f.suffix=='.onnx' and len(data)<1_000_000: raise SystemExit('Model missing or truncated: '+str(f))
    if f.suffix=='.wasm' and not data.startswith(b'\x00asm'): raise SystemExit('Invalid WASM')
    if f.suffix=='.json': json.loads(data)
    files.append({'path':f.relative_to(base).as_posix(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
out={'version':'1','model':'Xenova/whisper-tiny','revision':sys.argv[2],'runtime':'3.7.6','files':files,'bytes':sum(f['bytes'] for f in files)}
(base/'manifest.json').write_text(json.dumps(out,indent=2)+'\n')
print('VOICE ASSETS:',out['bytes'],'bytes;',len(files),'files')
PY
