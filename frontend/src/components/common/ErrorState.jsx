import Button from "./Button";

export default function ErrorState({ title = "A quiet interruption", message, onRetry }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.28em] text-rose">Unable to continue</p>
      <h2 className="mt-3 font-serif text-3xl">{title}</h2>
      <p className="mt-3 text-muted">{message}</p>
      {onRetry ? (
        <Button className="mt-8" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
