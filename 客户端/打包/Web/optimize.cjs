// node 客户端/打包/Web/optimize.cjs
// 只从客户端原件生成 Web 缓存。重复运行会复用未变化的模型并补齐新增资产。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const sharp = require('node:module').createRequire(path.resolve(__dirname,'../../源码/package.json'))('sharp');

const input = path.resolve(__dirname, '../../app/assets');
const output = path.resolve(__dirname, '../../../发布/Web构建缓存/模型');
const people = new Set(['dayu', 'houyi', 'mi', 'zhu', 'ai', 'yi', 'tushan']);
const towns = new Set(['weiwan', 'shitan', 'gaoan']);
const profile = fs.readFileSync(__filename);
const mib = bytes => (bytes / 1048576).toFixed(2);
const padded = n => Math.ceil(n / 4) * 4;

function read(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB 尚未写入完整');
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON');
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, end));
  assert.equal(bytes.readUInt32LE(end + 4), 0x004e4942);
  assert.equal(end + 8 + bytes.readUInt32LE(end), bytes.length);
  assert.equal(doc.buffers.length, 1, '仅支持自带单个二进制缓冲区的 GLB');
  const buffer = doc.buffers[0];
  assert(!buffer.uri && padded(buffer.byteLength) === bytes.length - end - 8);
  const views = doc.bufferViews.map(({ buffer: id, byteOffset = 0, byteLength }) => {
    assert(id === 0 && byteOffset >= 0 && byteLength > 0 && byteOffset + byteLength <= buffer.byteLength);
    return bytes.subarray(end + 8 + byteOffset, end + 8 + byteOffset + byteLength);
  });
  return { doc, views };
}

function write(doc, views) {
  let size = 0;
  for (const [i, bytes] of views.entries()) {
    Object.assign(doc.bufferViews[i], { byteOffset: size, byteLength: bytes.length });
    size += padded(bytes.length);
  }
  doc.buffers[0].byteLength = size;
  const json = Buffer.from(JSON.stringify(doc)), n = padded(json.length);
  const bytes = Buffer.alloc(28 + n + size);
  [0x46546c67, 2, bytes.length, n, 0x4e4f534a].forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
  json.copy(bytes, 20);
  bytes.fill(0x20, 20 + json.length, 20 + n);
  bytes.writeUInt32LE(size, 20 + n);
  bytes.writeUInt32LE(0x004e4942, 24 + n);
  views.forEach((v, i) => v.copy(bytes, 28 + n + doc.bufferViews[i].byteOffset));
  return bytes;
}

// 按材质实际引用查找贴图。大禹脸部与服装使用不同的 UV 和底色，共用一张法线图。
function slots(doc) {
  const roles = new Map();
  function add(texture, role) {
    if (!texture) return;
    const image = doc.images[doc.textures[texture.index].source];
    const i = image.bufferView;
    assert(Number.isInteger(i) && !image.uri, '贴图必须内嵌于 GLB');
    assert(!roles.has(i) || roles.get(i) === role, '同一张贴图的用途不兼容');
    roles.set(i, role);
  }
  for (const mat of doc.materials ?? []) {
    add(mat.pbrMetallicRoughness?.baseColorTexture, 'color');
    add(mat.emissiveTexture, 'color');
    add(mat.normalTexture, 'normal');
    add(mat.pbrMetallicRoughness?.metallicRoughnessTexture, 'orm');
    add(mat.occlusionTexture, 'orm');
  }
  return roles;
}

async function convert(source, roles, edge, key) {
  const doc = structuredClone(source.doc), views = source.views.slice();
  doc.asset.extras = { ...doc.asset.extras, webSource: key };
  for (const [i, role] of roles) {
    const limit = role === 'orm' ? edge / 2 : edge;
    const image = sharp(views[i], { failOn: 'error' });
    const meta = await image.metadata();
    image.resize(limit, limit, { fit: 'inside', withoutEnlargement: true });
    // 金属、粗糙和遮蔽各占独立通道，缩放后用 PNG 保留数值及透明裁剪。
    const png = role === 'orm' || meta.hasAlpha;
    views[i] = png ? await image.png().toBuffer() : await image.jpeg({
      quality: (role === 'normal' ? 91 : 86) + (edge > 1024 ? 2 : 0),
      chromaSubsampling: '4:4:4', optimiseCoding: true, progressive: true
    }).toBuffer();
    for (const img of doc.images) {
      if (img.bufferView === i) img.mimeType = png ? 'image/png' : 'image/jpeg';
    }
  }
  return write(doc, views);
}

async function verify(source, bytes, roles, edge, key) {
  const { doc, views } = read(bytes);
  assert.equal(doc.asset.extras?.webSource, key);
  for (const k of ['materials', 'textures', 'samplers', 'nodes', 'meshes', 'accessors', 'animations', 'skins']) {
    assert.deepEqual(doc[k], source.doc[k]);
  }
  assert.equal(views.length, source.views.length);
  const sizes = [];
  for (const [i, view] of views.entries()) {
    if (!roles.has(i)) {
      assert(view.equals(source.views[i]), '几何或其他非图像数据被意外改动');
      continue;
    }
    const role = roles.get(i);
    const meta = await sharp(view).metadata();
    const original = await sharp(source.views[i]).metadata();
    assert.equal(Math.max(meta.width, meta.height),
      Math.min(role === 'orm' ? edge / 2 : edge, Math.max(original.width, original.height)));
    assert.equal(meta.format, role === 'orm' || original.hasAlpha ? 'png' : 'jpeg');
    if (original.hasAlpha) assert(meta.hasAlpha);
    if (meta.format === 'jpeg') assert.equal(meta.chromaSubsampling, '4:4:4');
    for (const img of doc.images) {
      if (img.bufferView === i) assert.equal(img.mimeType, 'image/' + meta.format);
    }
    sizes.push(role + ' ' + meta.width + '×' + meta.height);
  }
  return sizes.join(', ');
}

async function optimize(file) {
  const name = path.basename(file);
  const id = path.parse(name).name.toLowerCase();
  const edge = people.has(id) ? 1536 : towns.has(id) ? 1024 : 768;
  const dst = path.join(output, name);
  const raw = fs.readFileSync(path.join(input, file));
  const source = read(raw), roles = slots(source.doc);
  // 将源文件、压缩方案与依赖版本共同作为缓存键，换机器拷贝后也不依赖修改时间。
  const key = createHash('sha256').update(profile).update(sharp.versions.sharp).update(name).update(raw).digest('hex');
  let bytes, sizes, reused = false;
  if (fs.existsSync(dst)) {
    assert(fs.lstatSync(dst).isFile(), '目标必须是普通文件');
    try {
      bytes = fs.readFileSync(dst);
      sizes = await verify(source, bytes, roles, edge, key);
      reused = true;
    } catch { /* 源件、配置变化或缓存不完整，直接从客户端原件重新生成。 */ }
  }
  if (!reused) {
    bytes = await convert(source, roles, edge, key);
    sizes = await verify(source, bytes, roles, edge, key);
    const temp = dst + '.' + process.pid + '.tmp';
    try {
      fs.writeFileSync(temp, bytes, { flag: 'wx' });
      fs.renameSync(temp, dst);
    } finally { fs.rmSync(temp, { force: true }); }
  }
  console.log(name, reused ? '复用' : '生成', sizes, mib(raw.length), '→', mib(bytes.length), 'MiB');
  return { from: raw.length, to: bytes.length, reused };
}

async function main() {
  const files = fs.readdirSync(input, { recursive: true })
    .filter(f => /\.glb$/i.test(f) && fs.lstatSync(path.join(input, f)).isFile()).sort();
  assert(files.length, '未发现客户端 GLB');
  assert.equal(new Set(files.map(f => path.basename(f).toLowerCase())).size, files.length,
    '有重复文件名，无法放入扁平的模型缓存目录');
  fs.mkdirSync(output, { recursive: true });
  assert.notEqual(fs.realpathSync(output), fs.realpathSync(input));
  let from = 0, to = 0, cached = 0;
  for (const file of files) {
    const result = await optimize(file);
    from += result.from;
    to += result.to;
    if (result.reused) cached++;
  }
  console.log('共', files.length, '件，复用', cached, '件，', mib(from), '→', mib(to), 'MiB');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
