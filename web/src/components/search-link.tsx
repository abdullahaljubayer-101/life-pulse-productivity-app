import { Search } from "lucide-react";
import { Link } from "react-router";

/** On a computer, the search is in the side menu. */
export function SearchLink() {
  return (
    <Link to="/search" aria-label="Search" className="-my-1 flex size-11 shrink-0 items-center justify-center rounded-full md:hidden">
      <Search aria-hidden size={24} />
    </Link>
  );
}
