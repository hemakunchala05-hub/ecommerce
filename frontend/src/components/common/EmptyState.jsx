import { Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "./Button";

export default function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  to,
}) {
  return (
    <div className="mx-auto max-w-lg px-6 py-20 text-center">
      <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-cream text-gold">
        <Sparkles className="h-6 w-6" />
      </div>
      <h2 className="font-serif text-3xl">{title}</h2>
      <p className="mt-3 text-muted">{body}</p>
      {actionLabel && to ? (
        <Button as={Link} to={to} className="mt-8" variant="outline">
          {actionLabel}
        </Button>
      ) : null}
      {actionLabel && onAction && !to ? (
        <Button className="mt-8" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
