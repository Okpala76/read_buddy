import Link from "next/link";
import { productNavigation, isNavigationItemActive } from "./navigation";

export function QuickNav({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Quick navigation"
      className="bg-card/95 fixed inset-x-0 bottom-0 z-30 border-t px-1 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] shadow-sm backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5">
        {productNavigation.slice(0, 5).map(({ href, name, icon: Icon }) => {
          const active = isNavigationItemActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                "motion-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold " +
                (active
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-muted")
              }
            >
              <Icon
                aria-hidden
                className="size-5"
                strokeWidth={active ? 2.5 : 1.75}
              />
              {name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
