> **Optional, ET365/SPFx only.** Copied unchanged from `et365-coding-style`. Use it only when the project really uses SharePoint Framework, Fluent UI v8 and `ETHomeConfigManager`. The generic rules in `../SKILL.md` apply either way, and where they differ (config passing, build commands, `Sweet` alerts) this file wins for ET365 code.

# ET365 Project Rules

These are project facts that you can't work out from reading one file. They're kept from `vijay-skill`, with its errors fixed.

---

## 1. Folder structure

**Small feature** (1–2 screens, panels or dialogs): put everything flat in one folder. Don't create subfolders.

```text
<FeatureName>/
├── <FeatureName>Dialog.tsx      # view only
├── use<FeatureName>.ts          # state, validation calls, actions
├── <FeatureName>Service.ts      # SharePoint / HTTP calls
├── <FeatureName>Helper.ts       # pure logic, defaults, validators
└── <FeatureName>Type.ts         # I-interfaces, T-types, constant maps
```

**Large feature** (3+ screens, panels or dialogs, or Context + Provider):

```text
<FeatureName>/
├── components/                  # one file per screen, panel or dialog; small pieces live inside it
├── hook/                        # use<FeatureName>.ts + <FeatureName>Context.tsx (separate files)
└── utility/
    ├── <FeatureName>Type.ts
    ├── <FeatureName>Service.ts
    └── <FeatureName>Helper.ts
```

- Don't create micro-files such as `*Validator.ts`, `*Evaluator.ts` or `*DefaultFields.ts`. Validators belong in `*Helper.ts`.
- Components follow split rules (a)–(d) in [SKILL.md §4](../SKILL.md#splitting-files-medium-granularity). Small view-only pieces are local components in the screen's file. Don't create a component file under about 80 lines unless it's shared by two or more screens or opens on its own.
- Consider a second Helper file (e.g. `<FeatureName>RuntimeHelper.ts`) only when `*Helper.ts` passes about 700 lines, and only along a clear domain boundary. This is a soft limit, so a cohesive file stays whole.
- Keep `hook/` to one main hook plus the Context file. Consider a sub-hook only when the main hook passes about 500 lines.
- **Simple utility functions never get their own file.** Put them in the `AllUtilities.ts` inside the allNPMPackage: `allNPMPackage/src/ETNPM_Main/CommonFunctions/AllUtilities.ts`. A utility function is a small, pure function that is used by several screens or could be used by other features, such as building values, formatting or converting. Don't create a `*Helper.ts` or `*Utils.ts` just to hold it. `<Feature>Helper.ts` is only for a feature folder's own logic (validators, defaults, feature rules).
  - ❌ a new `CommonFunctions/Email/emailPlaceholderHelper.ts` holding only `getExpenseEmailPlaceholderValues`
  - ✅ `getExpenseEmailPlaceholderValues` added to `CommonFunctions/AllUtilities.ts`

## 2. Configuration (`ETHomeConfigManager`)

```ts
const {
  strings,
  useAppSelector,
  useAppDispatch,
  SweetAlerts,
  sp,
  SPHttpClient,
  ContextService,
  SettingsService,
  useNavigate,
  useParams,
  useSearchParams,
  isHRMS,
} = ETHomeConfigManager.getConfig();
```

- Destructure only what you use.
- Never use the legacy `ETsettingsConfigManager.getConfig()`.
- **Read config where it's used, never pass it down.** Every component, hook, Service and Helper that needs a config value calls `getConfig()` itself. Config values are never props or function parameters.

```tsx
// ❌ passed down
<CustomFormConditionRow strings={strings} condition={condition} />
export const getOperatorLabel = (operator: TConditionOperator, strings: any): string => { ... };
export const updateItem = async (itemId: number, ContextService: any) => { ... };

// ✅ read where used
const CustomFormConditionRow = ({ condition }: ICustomFormConditionRowProps) => {
    const { strings } = ETHomeConfigManager.getConfig();
    ...
};

export const getOperatorLabel = (operator: TConditionOperator): string => {
    const { strings } = ETHomeConfigManager.getConfig();
    ...
};
```

- **Hooks from the config** (`useAppSelector`, `useAppDispatch`, `SweetAlerts`, `useFetch…`, `useNavigate`) follow React's hook rules. Call them only at the top of components and hooks, never inside Helpers, Services, loops or conditions.
- **A value produced by a hook** (`settings` from `useAppSelector`, the `Sweet` function from `SweetAlerts`) can be passed to a Helper as a parameter, because the Helper can't call the hook itself.
- Date format:
  ```ts
  const settings: any = useAppSelector(
    (state: any) => state?.ETSettingsValue?.Settings,
  );
  const hcmFormat: any = useAppSelector(
    (state: any) => state.HCMSettingsSlice?.settingdateformat,
  );
  const dateFormatType = settings?.DateFormat?.toUpperCase() || 'MM/DD/YYYY';
  const displayDateFormat = isHRMS
    ? hcmFormat || dateFormatType
    : dateFormatType;
  ```
  Store and pass dates as `"MM/DD/YYYY"` strings, and format them for display only.

## 3. Strings (localization)

For each new UI string:

1. Add it to `enj.js`: `ConfirmSaveMessage: "Are you sure you want to save these changes?",`
2. Add its type to `strings.ts`: `ConfirmSaveMessage: string;`
3. Use it with a fallback: `strings?.ConfirmSaveMessage || "Are you sure you want to save these changes?"`

- Always write `strings?.Key`, never `strings.Key`, and make the fallback the English text of that key.
- No `:` or `;` inside string values (write `"Form Name"`, not `"Form Name:"`).
- Full alert and confirmation sentences end with `.` or `?`.

## 4. Theme CSS variables

Never use hex, rgb or named colours. Use these variables, which `setThemeVariables_ET365` sets.

#### Surfaces and backgrounds

| Use                                 | Variable                                     |
| :---------------------------------- | :------------------------------------------- |
| Card, form or content surface       | `var(--lightThemeBGcolorWhite)`              |
| Page or dashboard outer canvas      | `var(--DashboardBGColor)`                    |
| Panel, drawer or modal background   | `var(--PannelBackGround)` _(exact spelling)_ |
| Settings or subtle inset section    | `var(--settingBgColor)`                      |
| Secondary panel or switcher surface | `var(--lightThemePanelBGSwitcher)`           |
| Row or list item hover              | `var(--lightThemeHoverBGColor)`              |

#### Accents and buttons

| Use                                          | Variable                               |
| :------------------------------------------- | :------------------------------------- |
| Primary button, header or accent background  | `var(--lightdarkBG)`                   |
| Text or icon on `--lightdarkBG`              | `var(--lightdarkColor)`                |
| Primary hover background                     | `var(--lightdarkHoverBG)`              |
| Secondary or subtle action button background | `var(--lightThemeActionButtonBGBlack)` |
| Dark accent or secondary header              | `var(--lightdarkBGGray)`               |

#### Text and icons

| Use                               | Variable                             |
| :-------------------------------- | :----------------------------------- |
| Body, label and heading text      | `var(--lightThemeTextColorBlack)`    |
| Section, tab or column title text | `var(--lightThemePivotTextBlack)`    |
| Switcher or secondary label text  | `var(--lightThemeSwitcherTextColor)` |
| Settings and action icons         | `var(--settingIconColor)`            |
| General UI icons                  | `var(--textIconColor)`               |

#### Borders, tables, tabs and toggles

| Use                              | Variable                                                                     |
| :------------------------------- | :--------------------------------------------------------------------------- |
| Border or divider                | `var(--lightThemeBorderColor)`                                               |
| Table header or tinted highlight | `var(--lightdarkBGTable)`                                                    |
| Zebra row                        | `var(--lightThemeDetailsListBGEvenOdd)`                                      |
| Active tab background and text   | `var(--pivotSelectedBGColor)` / `var(--pivotSelectedTextColor)`              |
| Toggle track on / off            | `var(--lightThemeToggleBtnOn)` / `var(--lightThemeToggleBtnOff)`             |
| Toggle thumb on / off            | `var(--lightThemeToggleCircleBtnOn)` / `var(--lightThemeToggleCircleBtnOff)` |

**Pairing:** surface `--lightThemeBGcolorWhite` goes with text `--lightThemeTextColorBlack`. Primary `--lightdarkBG` goes with `--lightdarkColor`.

## 5. CSS

```css
.ETApprovalRuleContainer {
  background-color: var(--lightThemeBGcolorWhite);
  color: var(--lightThemeTextColorBlack);
  border: 1px solid var(--lightThemeBorderColor);
}

.ETApprovalRuleContainer .ETApprovalRuleTitle {
  color: var(--lightThemePivotTextBlack);
}

.ETApprovalRuleContainer .ETApprovalRulePill.is-selected {
  background-color: var(--lightdarkBGGray);
  font-weight: 600;
}
```

- Class names are `ET` + PascalCase with full words (`ETRecurringCardTitle`, not `ETRcTtl`).
- Scope every child rule under the feature's container class so styles don't leak.
- State modifiers are `is-selected`, `is-active` and so on.
- No inline `style={{ ... }}`. Add a class instead.
- **Where CSS goes:** small features use `assets/UIComponents.css` or `assets/ETMainStyles.css`. Large features use `assets/<FeatureName>.css`. Never put a CSS file inside the feature folder.
- If you edit a CSS file that uses another naming style (e.g. `ETCustomForms.css` uses `.ET-kebab-case`), match that file.

## 6. UI components

- Fluent UI **v8** (`@fluentui/react`) for now, with a move to v9 planned. Wrappers keep that migration small.
- Check `ETNPM_Main/UIComponents/` before writing JSX. Wrappers available: `ButtonWrapper`, `CallOut` (`CalloutBox`), `CheckBoxWrapper`, `CommandBarWrapper`, `DatePicker` (`DatePickerWrapper`), `Dialogs` (`CustomDialog`), `InfoLabelWrapper`, `Modals`, `PanelWrapper`, `PeoplePickerWrapper`, `RenderActionMenu`, `SearchBoxWrapper`, `SelectWrapper`, `TextFieldWrapper`, `ToggleWrapper`, `Shimmers/`.
- If a wrapper exists, use it instead of the raw Fluent control. If a generic control has no wrapper, create one in `UIComponents/` with its styles in `UIComponents.css`.
- react-select dropdowns use `CustomReactSelectStyles` / `getCustomReactSelectStyles(width)` from `CommonFunctions/CustomStyles`, plus `menuPortalTarget={document.body}`. The selected value is `options.find(o => o.value === selected) || null`.

### PanelWrapper

- Always mount it conditionally: `{isPanelOpen && <PanelWrapper isOpen={isPanelOpen} ... />}`. A closed panel left in the DOM breaks SweetAlerts and layer stacking.
- `PanelWrapper` already sets `layerProps={{ eventBubblingEnabled: true }}`. If you pass `panelProps.layerProps`, it **replaces** that setting, so include `eventBubblingEnabled: true` yourself:
  ```tsx
  {isEditOpen &&
      <PanelWrapper
          isOpen={isEditOpen}
          panelProps={{ layerProps: { eventBubblingEnabled: true, hostId: "MyLayerHost" } }}
          ...
      />}
  ```

## 7. SweetAlerts and SweetPrompt

```ts
const { SweetAlert: Sweet, SweetPrompt } = SweetAlerts('#FeatureAlert');

Sweet(
  'error',
  strings?.PleaseFillRequiredFields || 'Please fill all required fields.',
);

const result = await SweetPrompt(
  'warning',
  strings?.ConfirmSaveMessage || 'Are you sure you want to save these changes?',
);
if (!result.isConfirmed) return;
```

- `SweetPrompt` returns a promise, and the user confirmed when `result.isConfirmed` is true.
- The element with the id you passed must be in the JSX, e.g. `<div className="ETFeatureContainer" id="FeatureAlert">`.
- Confirm before a save, update or delete that the user would want to check. Don't add a prompt for every small automatic save.
