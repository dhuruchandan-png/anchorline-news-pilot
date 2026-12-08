import Link from "next/link";
export default function NotFound() { return <section><div className="hdr"><div><h1>Not found</h1><p>That page or trade does not exist.</p></div></div><Link href="/" className="linkbtn">Back to the start</Link></section>; }
