import { InputControl } from './form-controls';
import { EcorideCloseIcon } from '@/icons-barrel';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ParsedEmailEntries {
  emails: string[];
  invalidEmails: string[];
}

export function parseEmailEntries(
  values: string[],
): ParsedEmailEntries {
  const entries = values
    .flatMap((value) => value.split(/[;,]/))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const emails = Array.from(
    new Set(
      entries.filter((value) => EMAIL_PATTERN.test(value)),
    ),
  );
  const invalidEmails = Array.from(
    new Set(
      entries.filter((value) => !EMAIL_PATTERN.test(value)),
    ),
  );
  return { emails, invalidEmails };
}

export function EmailListField({
  label,
  emails,
  draft,
  onDraftChange,
  onEmailsChange,
  onValidationError,
  required = false,
  disabled = false,
}: {
  label: string;
  emails: string[];
  draft: string;
  onDraftChange: (value: string) => void;
  onEmailsChange: (emails: string[]) => void;
  onValidationError: (message: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const commitDraft = () => {
    if (!draft.trim()) return;
    const parsed = parseEmailEntries([...emails, draft]);
    if (parsed.invalidEmails.length > 0) {
      onValidationError(
        `Invalid email${parsed.invalidEmails.length === 1 ? '' : 's'}: ${parsed.invalidEmails.join(', ')}`,
      );
      return;
    }
    if (parsed.emails.length > 20) {
      onValidationError(
        'A company can have at most 20 contact emails.',
      );
      return;
    }
    onEmailsChange(parsed.emails);
    onDraftChange('');
    onValidationError('');
  };

  return (
    <div className="min-w-0">
      <label
        className="mb-1 block text-xs font-medium text-muted-foreground"
        htmlFor="company-contact-emails"
      >
        {label}
        {required ? ' *' : ''}
      </label>
      <div className="rounded-md border border-border bg-background p-2 focus-within:ring-2 focus-within:ring-primary/30">
        {emails.length > 0 ? (
          <div
            className="mb-2 flex flex-wrap gap-1.5"
            aria-label="Selected company contact emails"
          >
            {emails.map((email) => (
              <span
                key={email}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
              >
                <span className="truncate">{email}</span>
                <button
                  type="button"
                  className="rounded-full p-0.5 hover:bg-primary/15 focus:outline-none focus:ring-2 focus:ring-primary/40"
                  aria-label={`Remove ${email}`}
                  disabled={disabled}
                  onClick={() =>
                    onEmailsChange(
                      emails.filter(
                        (value) => value !== email,
                      ),
                    )
                  }
                >
                  <EcorideCloseIcon sx={{ fontSize: 14 }} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <InputControl
          id="company-contact-emails"
          type="text"
          inputMode="email"
          autoComplete="off"
          className="border-0 bg-transparent px-1 py-1 shadow-none focus:ring-0"
          value={draft}
          disabled={disabled}
          placeholder={
            emails.length === 0
              ? 'admin@company.com; finance@company.com'
              : 'Add another email'
          }
          onChange={(event) =>
            onDraftChange(event.target.value)
          }
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitDraft();
            }
          }}
        />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Separate addresses with a comma or semicolon. They
        become removable badges when you leave the field.
      </p>
    </div>
  );
}
