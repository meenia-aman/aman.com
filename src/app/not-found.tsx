import Link from "next/link";

export default function NotFound() {
  return <div className="site-width standalone"><h1>Page not found</h1><p>Check the address or return to the homepage.</p><Link className="text-link" href="/">Return home</Link></div>;
}
