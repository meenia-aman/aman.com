import {
  Cable,
  Cloud,
  Code2,
  Database,
  KeyRound,
  PanelsTopLeft,
  Smartphone,
  Terminal,
} from "lucide-react";
import {
  siDaisyui,
  siDocker,
  siExpress,
  siFastapi,
  siJavascript,
  siJsonwebtokens,
  siMdx,
  siMongodb,
  siNextdotjs,
  siNginx,
  siNodedotjs,
  siOpenjdk,
  siPaypal,
  siPostgresql,
  siPrisma,
  siPython,
  siRazorpay,
  siReact,
  siRedis,
  siShadcnui,
  siStripe,
  siTailwindcss,
  siTypescript,
} from "simple-icons";
import { BrandIcon } from "./brand-icon";

const brands = new Map(
  Object.entries({
    daisyui: siDaisyui,
    docker: siDocker,
    express: siExpress,
    expressjs: siExpress,
    fastapi: siFastapi,
    java: siOpenjdk,
    javascript: siJavascript,
    jwt: siJsonwebtokens,
    mdx: siMdx,
    mongodb: siMongodb,
    nextjs: siNextdotjs,
    nginx: siNginx,
    nodejs: siNodedotjs,
    paypal: siPaypal,
    postgresql: siPostgresql,
    postgres: siPostgresql,
    prisma: siPrisma,
    python: siPython,
    razorpay: siRazorpay,
    react: siReact,
    reactjs: siReact,
    redis: siRedis,
    shadcnui: siShadcnui,
    stripe: siStripe,
    tailwindcss: siTailwindcss,
    typescript: siTypescript,
  }),
);

const symbols = new Map(
  Object.entries({
    alembic: Database,
    angularjs: PanelsTopLeft,
    aws: Cloud,
    judge0: Terminal,
    nextauth: KeyRound,
    oauth20: KeyRound,
    reactnative: Smartphone,
    restapis: Cable,
    systemdesign: PanelsTopLeft,
    websocket: Cable,
    websockets: Cable,
  }),
);

export function technologyKey(technology: string) {
  return technology.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function TechnologyIcons({
  technologies,
}: {
  technologies: readonly string[];
}) {
  if (!technologies.length) return null;

  return (
    <ul className="technology-icons" role="list" aria-label="Technologies">
      {technologies.map((name) => {
        const key = technologyKey(name);
        const brand = brands.get(key);
        const Icon = symbols.get(key) ?? Code2;

        return (
          <li key={name}>
            <span
              className="technology-icon"
              role="img"
              aria-label={name}
              tabIndex={0}
            >
              {brand ? (
                <BrandIcon icon={brand} />
              ) : (
                <Icon size={17} aria-hidden="true" />
              )}
              <span className="technology-name" aria-hidden="true">
                {name}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
