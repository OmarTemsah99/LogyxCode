import { marked, Marked } from 'marked';

const customMarked = new Marked({
  gfm: true,
  breaks: true,
});

customMarked.use({
  renderer: {
    strong(token) { return `<strong class="text-[#6155f5] font-bold">${this.parser.parseInline(token.tokens)}</strong>`; },
    em(token) { return `<em class="italic opacity-80">${this.parser.parseInline(token.tokens)}</em>`; },
    del(token) { return `<del class="line-through opacity-50">${this.parser.parseInline(token.tokens)}</del>`; },
    hr() { return `<hr class="my-6 border-[#6155f5]/20 shadow-[0_0_10px_rgba(97,85,245,0.1)]" />`; },
    code(token) {
      const escaped = token.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      return `<pre class="bg-[#1a1a2e]/90 dark:bg-black/60 p-4 rounded-xl border border-[#6155f5]/20 my-4 font-mono text-[11px] overflow-x-auto text-[#6155f5] dark:text-[#6155f5]/90 shadow-2xl backdrop-blur-md"><code>${escaped}</code></pre>`;
    },
    codespan(token) {
      const escaped = token.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      return `<code class="bg-[#6155f5]/10 dark:bg-[#6155f5]/15 px-1.5 py-0.5 rounded-md text-[#6155f5] font-mono text-[11px] border border-[#6155f5]/10">${escaped}</code>`;
    },
    paragraph(token) {
      return `<p class="mb-3 leading-relaxed">${this.parser.parseInline(token.tokens)}</p>`;
    }
  }
});

console.log(customMarked.parse('**Bold text** and `"><img src=x onerror=alert(1)>`'));
