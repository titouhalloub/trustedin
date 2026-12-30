import { describe, expect, it } from '@jest/globals';
import { decodeEntities, htmlToText } from '../htmlText';

describe('web codes in imported text', () => {
  it('turns named and numbered codes into characters', () => {
    expect(decodeEntities('With 60 million users and&hellip;')).toBe('With 60 million users and…');
    expect(decodeEntities('R&amp;D &#8217;24 &#x2013; caf&eacute; &Eacute;cole &ccedil;a &euro;5&nbsp;k &AMP; &#160;x')).toBe('R&D ’24 – café École ça €5 k &  x');
  });
  it('leaves ordinary text and unknown codes alone', () => {
    for (const text of ['AT&T; R&D', '&unknown;', '&constructor;', '&#0;', '&#xD800;', '&#9999999;', '&qacute;', 'a & b', 'مهندس… ٪']) expect(decodeEntities(text)).toBe(text);
  });
  it('decodes once, so shown codes stay as written', () => expect(decodeEntities('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;'));
  it('removes tags before decoding', () => {
    expect(htmlToText('<style>p{}</style><p>One &lt;b&gt;</p><p>Two&hellip;</p>')).toBe('One <b>\nTwo…');
    expect(htmlToText('<p> </p>')).toBeNull();
    expect(htmlToText(null)).toBeNull();
  });
});
