import { permanentRedirect } from "next/navigation";

export default function LegacyBlog() {
  permanentRedirect("/writing");
}
