const { marked } = require('marked');
console.log(marked.parse('"><img src=x onerror=alert(1)>'));
