'use strict';
// The 2026-12-10 LIVE change (long broadcast keys join in the browser through
// the site's Agora SDK build) is the only intended difference in these
// functions. Contract tests undo exactly that change before comparing with
// their older baselines, so every other line is still checked.
const eol = text => (text.includes('\r\n') ? '\r\n' : '\n');
function undoLongKeyChange(name, text) {
  const n = eol(text), swap = (from, to) => {
    const a = from.join(n), b = to.join(n);
    if (!text.includes(a)) throw new Error(`${name}: expected long-key change not found`);
    text = text.replace(a, b);
  };
  if (name === 'liveEncryptionCandidates') {
    swap([
      '  // join, before signaling; more than 62 bytes produces DOMException code 0.',
      "  // Longer secrets go as given through the site's SDK build (plainSecret);",
      '  // truncating/decoding/hashing would change the key.',
      '  if(keyBytes>AGORA_PLAIN_SECRET_MAX_BYTES){',
      '    const error=new Error(`방송 암호화 키가 ${keyBytes}바이트로 웹에서 보낼 수 있는 길이(${AGORA_PLAIN_SECRET_MAX_BYTES}바이트)를 넘습니다. 키를 줄이거나 변환하면 Android와 달라집니다.`);'
    ], [
      '  // join, before signaling. More than 62 bytes produces DOMException code 0.',
      '  // Native accepts longer secrets; truncating/decoding/hashing changes the key.',
      '  if(keyBytes>62){',
      '    const error=new Error(`방송 암호화 키가 ${keyBytes}바이트여서 Agora Web SDK의 62바이트 제한을 초과합니다. 방송 송출 측과 함께 웹 호환 키를 사용하거나, 이 길이를 지원하는 공식 SDK/네이티브 플레이어가 필요합니다. 키를 줄이거나 변환하면 Android와 달라집니다.`);'
    ]);
    swap(['  return [{mode:"aes-256-gcm2",key,salt,...(keyBytes>62?{plainSecret:true}:{})}];'],
      ['  return [{mode:"aes-256-gcm2",key,salt}];']);
  }
  if (name === 'connectAgoraLive') {
    swap([
      '    try{',
      '      // A global SDK parameter: set before every join so a short key keeps the RSA wrap.',
      '      AgoraRTC.setParameter?.("ENCRYPT_AES",!enc.plainSecret);',
      '      if(enc.plainSecret && AgoraRTC.getParameter?.("ENCRYPT_AES")!==false){',
      '        const unsupported=new Error("이 Agora SDK는 긴 방송 암호화 키를 보낼 수 없습니다. 페이지를 새로고침해주세요.");',
      '        unsupported.code="AGORA_ENCRYPTION_SECRET_TOO_LONG";',
      '        throw unsupported;',
      '      }',
      '      client.setEncryptionConfig('
    ], ['    try{', '      client.setEncryptionConfig(']);
    swap(['saltBytes:enc.salt.length,secretSend:enc.plainSecret?"plain":"rsa"});'], ['saltBytes:enc.salt.length});']);
  }
  return text;
}
module.exports = {undoLongKeyChange};
