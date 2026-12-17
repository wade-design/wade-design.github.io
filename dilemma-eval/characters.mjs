// Shared visual pieces for the introduction and the recorded replay.
export function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function character(number = '') {
  const bot = element('span', 's-character');
  for (const cls of ['s-antenna', 's-ear s-ear-left', 's-ear s-ear-right']) bot.append(element('span', cls));
  const head = element('span', 's-head');
  for (const cls of ['s-eye s-eye-left', 's-eye s-eye-right', 's-smile', 's-cheek s-cheek-left', 's-cheek s-cheek-right']) head.append(element('span', cls));
  bot.append(head, element('span', 's-torso', number));
  for (const cls of ['s-arm s-arm-left', 's-arm s-arm-right', 's-foot s-foot-left', 's-foot s-foot-right']) bot.append(element('span', cls));
  return bot;
}

export function coins(container) {
  for (const [x, y] of [[18,39],[39,43],[59,40],[28,30],[49,31],[18,26],[62,29],[39,21],[27,18],[48,13],[38,7]]) {
    const coin = element('span', 's-coin');
    coin.style.left = `${x}px`; coin.style.top = `${y}px`;
    coin.setAttribute('aria-hidden', 'true'); container.append(coin);
  }
}
