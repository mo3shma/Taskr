import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders a comment (Markdown: bold, italic, lists, links, tables). Raw HTML is never rendered. */
export function CommentBody({ body }: { body: string }) {
  return (
    <div className="comment-md text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="underline">{children}</a>,
          table: ({ children }) => <div className="my-1 max-w-full overflow-x-auto"><table>{children}</table></div>,
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
