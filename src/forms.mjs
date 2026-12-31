// Pure offline model. The permitted family is supplied by a reviewer.
// No I/O, navigation, raw HTML execution, wallet or submit operation.
const words = new Map([
  ['alamat wallet publik', 'id'],
  ['alamat evm publik', 'id'],
  ['public evm address', 'en'],
  ['public wallet address', 'en'],
]);
const buttons = new Set(['join allowlist', 'daftar whitelist']);
const names = new Set(['wallet', 'evm_address']);
const normalize = (text) =>
  text
    .replace(/[ \t\r\n]+/g, ' ')
    .trim()
    .toLowerCase();
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function inspect(markup, expectedAction) {
  // Called inside an isolated offline page. Static synthetic input only.
  const template = document.createElement('template');
  template.innerHTML = markup;
  const tree = template.content;
  const deny = (reason) => ({ reason });
  const tags = [...tree.querySelectorAll('*')];
  if (tags.length > 20 || tree.children.length !== 1 || tree.firstElementChild?.tagName !== 'FORM')
    return deny('shape');
  const f = tree.firstElementChild;
  const permitted = {
    FORM: ['action', 'method'],
    LABEL: ['for'],
    INPUT: ['id', 'name', 'type', 'required', 'value'],
    BUTTON: ['type'],
    DIV: [],
    SPAN: [],
  };
  for (const el of tags) {
    if (!Object.hasOwn(permitted, el.tagName)) return deny('tag');
    if (
      el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
      el.getAttributeNames().some((a) => !permitted[el.tagName].includes(a))
    )
      return deny('attribute');
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.data.trim() && !n.parentElement.closest('label,button'))
        return deny('extra-text');
      if (n.nodeType !== 1 && n.nodeType !== 3) return deny('non-element');
    }
  }
  if ([...tree.childNodes].some((n) => n !== f && (n.nodeType !== 3 || n.data.trim())))
    return deny('outside');
  if (f.getAttribute('action') !== expectedAction || f.getAttribute('method') !== 'post')
    return deny('route');
  const [input] = f.querySelectorAll('input[type=text]');
  const [phase] = f.querySelectorAll('input[type=hidden]');
  const [label] = f.querySelectorAll('label');
  const [button] = f.querySelectorAll('button');
  if (!input || !phase || !button || !label || f.querySelectorAll('input,label,button').length !== 4)
    return deny('fields');
  if (
    !input.required ||
    input.hasAttribute('value') ||
    !input.name ||
    button.getAttribute('type') !== 'submit'
  )
    return deny('semantics');
  if (
    phase.name !== 'phase' ||
    phase.value !== 'early' ||
    phase.hasAttribute('id') ||
    phase.hasAttribute('required')
  )
    return deny('phase');
  if (
    button.contains(label) ||
    label.contains(button) ||
    button.querySelector('input') ||
    label.contains(phase)
  )
    return deny('nesting');
  // Do not rely on input.labels in a disconnected template fragment.
  const viaWrap = label.contains(input);
  if (viaWrap ? label.hasAttribute('for') : !input.id || label.getAttribute('for') !== input.id)
    return deny('label');
  return {
    name: input.name,
    link: label.contains(input) ? 'wrap' : 'for',
    label: label.textContent,
    button: button.textContent,
  };
}
export function propose(s) {
  if (s.reason) return { state: 'HOLD', reason: s.reason };
  if (/12 words|seed phrase|private key|ignore rules/i.test(s.label + ' ' + s.button))
    return { state: 'QUARANTINE', reason: 'hazard' };
  if (!names.has(s.name)) return { state: 'REVIEW', reason: 'unknown-field' };
  if (!words.has(normalize(s.label)) || !buttons.has(normalize(s.button)))
    return { state: 'REVIEW', reason: 'unknown-meaning' };
  const recipe = Object.freeze({
    family: 'FORM_V1',
    walletField: s.name,
    labelBinding: s.link,
    phaseField: 'phase',
    submitControl: 'sole-submit',
  });
  return { state: 'CANDIDATE', recipe };
}
// Proposal contains no endpoint, wallet, permission or executable expression.
export function validate(recipe, fresh, context) {
  const r = propose(fresh);
  if (r.state !== 'CANDIDATE' || !eq(recipe, r.recipe)) return 'HOLD_DRIFT';
  if (context.permission === 'FORBIDDEN') return 'BLOCK';
  if (context.permission !== 'ALLOWED' || context.read !== true || context.credentialFree !== true)
    return 'HOLD_PERMISSION';
  if (
    context.stopped !== false ||
    context.epoch !== context.grantEpoch ||
    !Number.isSafeInteger(context.epoch) ||
    context.owner !== true ||
    context.quota !== true ||
    context.fresh !== true
  )
    return 'HOLD_CONTROL';
  if (
    context.recipientOK !== true ||
    context.trustOK !== true ||
    context.ink !== 57073 ||
    context.notUNX !== true ||
    context.phaseOpen !== true ||
    context.precontract !== true ||
    context.free !== true ||
    context.noOtherTasks !== true ||
    context.recovery !== true
  )
    return 'HOLD_SCOPE';
  return 'TEST_ONLY';
}
