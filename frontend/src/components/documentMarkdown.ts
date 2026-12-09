import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { generateJSON } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';

export const documentExtensions = [StarterKit, Table, TableRow, TableHeader, TableCell];

export function parseMarkdown(text: string) {
  const html = DOMPurify.sanitize(marked.parse(text, { async: false }) as string);
  return generateJSON(html, documentExtensions);
}

// Upgrade legacy plain-text paragraphs in memory, without rewriting approved records.
export function formatDocument(content: any, fallback = ''): any {
  if (!content) return parseMarkdown(fallback || 'Start editing...');
  if (content.type === 'paragraph' && content.content?.every((node: any) => node.type === 'text' && !node.marks?.length)) {
    const text = content.content.map((node: any) => node.text || '').join('');
    return parseMarkdown(text).content || [];
  }
  if (!content.content) return content;
  return { ...content, content: content.content.flatMap((node: any) => formatDocument(node)) };
}
