import { Fragment, useMemo, type ReactNode } from 'react';
import { lexer, type Token, type Tokens } from 'marked';

/** Gives an address back when it is safe to open, or null. */
export function safeUrl(url: string): string | null {
  try {
    const { protocol, href } = new URL(url);
    return ['https:', 'http:', 'mailto:'].includes(protocol) ? href : null;
  } catch {
    // Relative addresses lead nowhere outside of the host app
    return null;
  }
}

/** Turns the entities the lexer writes back into characters: React escapes them again. */
function plain(text: string): string {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

function many(tokens: Token[] | undefined): ReactNode {
  return tokens?.map((token, index) => <Fragment key={index}>{one(token)}</Fragment>);
}

/** Renders one token as elements. HTML is shown as the text it is, and images as links. */
function one(token: Token): ReactNode {
  switch (token.type) {
    case 'space':
    case 'def':
      return null;
    case 'heading':
      // The page has its own titles: the ones of an answer are only strong text
      return <p className="md-title">{many(token.tokens)}</p>;
    case 'paragraph':
      return <p>{many(token.tokens)}</p>;
    case 'text':
      return token.tokens ? many(token.tokens) : plain((token as Tokens.Text).text);
    case 'strong':
      return <strong>{many(token.tokens)}</strong>;
    case 'em':
      return <em>{many(token.tokens)}</em>;
    case 'del':
      return <del>{many(token.tokens)}</del>;
    case 'codespan':
      return <code>{plain((token as Tokens.Codespan).text)}</code>;
    case 'code':
      return (
        <pre tabIndex={0}>
          <code>{(token as Tokens.Code).text}</code>
        </pre>
      );
    case 'br':
      return <br />;
    case 'hr':
      return <hr />;
    case 'blockquote':
      return <blockquote>{many(token.tokens)}</blockquote>;
    case 'list': {
      const { ordered, start, items } = token as Tokens.List;
      const children = items.map((item, index) => <li key={index}>{many(item.tokens)}</li>);
      return ordered ? <ol start={Number(start) || 1}>{children}</ol> : <ul>{children}</ul>;
    }
    case 'table': {
      const { header, rows } = token as Tokens.Table;
      return (
        <div className="md-table" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {header.map((cell, index) => (
                  <th key={index}>{many(cell.tokens)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column}>{many(cell.tokens)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'link':
    case 'image': {
      const { href, text, tokens } = token as Tokens.Link;
      const url = safeUrl(href);
      const label = token.type === 'link' ? many(tokens) : plain(text || href);
      if (!url) return label;
      return (
        <a href={url} target="_blank" rel="noopener noreferrer nofollow">
          {label}
        </a>
      );
    }
    case 'escape':
      return plain((token as Tokens.Escape).text);
    default:
      return token.raw;
  }
}

/** Shows Markdown without ever writing HTML. */
export function Markdown({ text }: { text: string }): ReactNode {
  const tokens = useMemo(() => lexer(text, { gfm: true, breaks: true }), [text]);
  return <div className="md">{many(tokens)}</div>;
}
