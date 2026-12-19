import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { language, t } from '../shared/i18n';

const languages = { pl: 'Polski', en: 'English' };

const buttonClasses = {
  auth: 'auth-link-button auth-language',
  profile: 'tasks-filter-button',
  settings: 'settings-button',
};

export function LanguageSwitch({
  csrfToken,
  variant = 'profile',
}: {
  csrfToken: string;
  variant?: keyof typeof buttonClasses;
}) {
  const next = location.pathname + (variant === 'settings' ? location.search + location.hash : '');
  return (
    <form
      method="post"
      action={`${document.documentElement.dataset.languageUrl}?next=${encodeURIComponent(next)}`}
    >
      <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
      <Dropdown
        label={`${t('Język aplikacji')}: ${languages[language]}`}
        className="language-picker"
        triggerClassName={buttonClasses[variant]}
        menuClass="language-menu"
        searchable={false}
        trigger={
          <>
            {variant !== 'settings' && <Icon name="globe" />}
            {languages[language]}
            <Icon name="chevron-down" className="language-caret" />
          </>
        }
      >
        {(close) =>
          Object.entries(languages).map(([code, name]) => {
            const selected = code === language;
            return (
              <button
                key={code}
                type={selected ? 'button' : 'submit'}
                name="language"
                value={code}
                lang={code}
                role="menuitemradio"
                aria-checked={selected}
                className={selected ? 'is-selected' : undefined}
                onClick={selected ? close : undefined}
              >
                {name}
                {selected && <Icon name="check" />}
              </button>
            );
          })
        }
      </Dropdown>
    </form>
  );
}
