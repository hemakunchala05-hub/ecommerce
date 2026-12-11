import { Link } from "react-router-dom";
import Button from "../../components/common/Button";

export default function UnauthorizedPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs uppercase tracking-[0.28em] text-rose">Restricted</p>
      <h1 className="mt-4 font-serif text-5xl">Studio access only</h1>
      <p className="mt-4 text-muted">
        This area is reserved for administrators. Your account does not have that role.
      </p>
      <Button as={Link} to="/" className="mt-8" variant="outline">
        Back to the atelier
      </Button>
    </div>
  );
}
