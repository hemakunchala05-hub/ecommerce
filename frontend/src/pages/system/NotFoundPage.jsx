import { Link } from "react-router-dom";
import Button from "../../components/common/Button";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs uppercase tracking-[0.28em] text-gold">404</p>
      <h1 className="mt-4 font-serif text-5xl">This corridor is empty</h1>
      <p className="mt-4 text-muted">The page you asked for is not part of the house.</p>
      <Button as={Link} to="/" className="mt-8">
        Return home
      </Button>
    </div>
  );
}
