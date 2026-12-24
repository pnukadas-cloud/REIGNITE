import Link from "next/link";
import { ArrowUp, Mail } from "lucide-react";
import { BRAND_PATHS } from "./brand-paths";
import { focusPinInput, scrollToLineup } from "./home/dom";

const footLink =
  "underline decoration-ivory/30 underline-offset-4 hover:decoration-gold hover:text-gold transition-colors";

const SOCIALS = [
  { label: "Instagram", href: "https://www.instagram.com/ieee_cs_gitam/", icon: BRAND_PATHS.instagram },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/ieee-cs-gitam/", icon: BRAND_PATHS.linkedin },
  { label: "GitHub", href: "https://github.com/ieeecsgitam", icon: BRAND_PATHS.github },
  { label: "WhatsApp", href: "https://chat.whatsapp.com/HYCmVmoBGxP7SPGzGcSAcn", icon: BRAND_PATHS.whatsapp },
  { label: "Email", href: "mailto:ieeecs_vzg@gitam.in", icon: null },
];

export function SiteFooter({
  isHost,
  canManageQuizzes = isHost,
}: {
  isHost: boolean;
  canManageQuizzes?: boolean;
}) {
  return (
    <footer className="site-footer relative text-ivory overflow-hidden">
      <div className="footer-columns hidden sm:block" aria-hidden />

      <div className="relative">
        <div className="page-wrap flex flex-col items-center gap-8 py-28 sm:py-40 text-center">
          <p className="font-poster uppercase text-ivory text-4xl sm:text-6xl tracking-tight leading-none">
            Beyond the classroom.
            <br />
            <span className="text-gold">Into the future.</span>
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Back to top"
            className="h-14 w-14 rounded-full bg-void border border-ivory/15 text-ivory/40 inline-flex items-center justify-center hover:border-gold hover:text-gold transition-colors"
          >
            <ArrowUp className="w-5 h-5" strokeWidth={1.25} />
          </button>
        </div>

        <div className="grid sm:grid-cols-3 border-t border-ivory/12 text-sm">
          <div className="px-5 sm:px-8 py-8 sm:pb-10 flex gap-4">
            <div className="flex flex-col gap-2 shrink-0">
              <img src="/brand/ieee-cs-logo.png" alt="IEEE Computer Society" className="h-10 w-10 object-contain" />
              <img src="/brand/gitam-cse-crest.png" alt="GITAM School of CSE" className="h-10 w-10 object-contain" />
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-ivory">IEEE Computer Society</h3>
              <p className="text-champagne/75 leading-relaxed">
                Student Chapter
                <br />
                GITAM School of Computer Science &amp; Engineering
              </p>
            </div>
          </div>

          <div className="px-5 sm:px-8 py-8 sm:pb-10 space-y-3 border-t sm:border-t-0 border-ivory/12">
            <h3 className="font-bold text-ivory">Play</h3>
            <p className="text-champagne/75">Grab the PIN off the projector and join from your phone.</p>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={focusPinInput} className={footLink}>
                  Join a quiz
                </button>
              </li>
              <li>
                <Link href="/checkin" className={footLink}>
                  Event check-in
                </Link>
              </li>
              <li>
                <Link href="/scoreboard" className={footLink}>
                  Live scoreboard
                </Link>
              </li>
              <li>
                <button type="button" onClick={scrollToLineup} className={footLink}>
                  {isHost ? "Host stage" : "Live quizzes"}
                </button>
              </li>
              {isHost ? (
                <li>
                  <Link href="/admin/event" className={footLink}>
                    Event admin
                  </Link>
                </li>
              ) : null}
              {canManageQuizzes ? (
                <li>
                  <Link href="/builder" className={footLink}>
                    Quiz studio
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>

          <div className="px-5 sm:px-8 py-8 sm:pb-10 space-y-3 border-t sm:border-t-0 border-ivory/12">
            <h3 className="font-bold text-ivory">Find us</h3>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-3">
              {SOCIALS.map(({ label, href, icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-2.5 hover:text-gold transition-colors">
                    <span className="h-7 w-7 rounded-full bg-champagne text-void inline-flex items-center justify-center group-hover:bg-gold transition-colors">
                      {typeof icon === "string" ? (
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden>
                          <path d={icon} />
                        </svg>
                      ) : (
                        <Mail className="w-3.5 h-3.5" strokeWidth={2} aria-hidden />
                      )}
                    </span>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="pt-2 text-champagne/75">
              <a href="https://www.computer.org" target="_blank" rel="noreferrer" className={footLink}>
                IEEE Computer Society
              </a>
              <span className="mx-2 text-ivory/25">·</span>
              <a href="https://www.gitam.edu" target="_blank" rel="noreferrer" className={footLink}>
                GITAM
              </a>
            </p>
          </div>
        </div>

        <div className="h-4 bg-champagne" aria-hidden />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 sm:px-8 py-5 text-sm text-champagne/80">
          <span>©{new Date().getFullYear()} IEEE CS GITAM</span>
          <span className="font-mono text-xs text-gold">REIGNITE · live quiz</span>
        </div>
      </div>
    </footer>
  );
}
