import { Heart, Plus, SearchX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Checkbox, Switch } from '../../ui/Checkbox';
import { Chip } from '../../ui/Chip';
import { Combobox } from '../../ui/Combobox';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { OtpField } from '../../ui/OtpField';
import { Pagination } from '../../ui/Pagination';
import { PasswordField } from '../../ui/PasswordField';
import { PriceRange } from '../../ui/PriceRange';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Select } from '../../ui/Select';
import { EmptyState, ErrorState, Skeleton } from '../../ui/States';
import { Table } from '../../ui/Table';
import { Tabs } from '../../ui/Tabs';
import { TextField } from '../../ui/TextField';
import { useToast } from '../../ui/Toast';

const LONG = 'Guri weyn oo ku yaalla xaafadda Hodan, magaalada Garoowe, una dhow suuqa weyn';
const CATEGORIES = ['Dhammaan', 'Guri', 'Dabaq', 'Hal qol', 'Dukaan', 'Dhul'];

const CITIES = [
  { value: 'garoowe', label: 'Garoowe', aliases: ['Garowe'] },
  { value: 'muqdisho', label: 'Muqdisho', aliases: ['Mogadishu'] },
  { value: 'hargeysa', label: 'Hargeysa', aliases: ['Hargeisa'] },
];
const ROWS = [
  { code: 'GH-000130', place: 'Hodan', price: '$435/bil' },
  { code: 'GH-000131', place: 'Waaberi', price: '$35/habeen' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 content-start gap-4 rounded-card border border-line bg-surface p-4">
      <h2 className="text-title">{title}</h2>
      {children}
    </section>
  );
}

/** Development only. Shows the real components with sample Somali text in every state. */
export function UiKitPage() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'rent' | 'sale'>('rent');
  const [category, setCategory] = useState('Guri');
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState<'dialog' | 'sheet' | null>(null);

  const [city, setCity] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [price, setPrice] = useState({ min: '', max: '' });
  const [tab, setTab] = useState<'about' | 'plan'>('about');
  const [page, setPage] = useState(1);
  const toast = useToast();

  return (
    <div className="grid gap-4">
      <h1 className="text-page">UI Kit</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Badhamada">
          <div className="flex flex-wrap gap-2">
            <Button variant="primary">Eeg faahfaahinta</Button>
            <Button>Ballan qabso</Button>
            <Button variant="accent" icon={<Plus size={20} />}>
              Ku dar hanti
            </Button>
            <Button variant="danger">Tirtir</Button>
            <Button variant="ghost">Jooji</Button>
            <Button disabled>Lama heli karo</Button>
            <Button variant="primary" loading>
              Waa la dirayaa
            </Button>
            <IconButton
              label={saved ? 'La kaydiyey' : 'Kaydi'}
              aria-pressed={saved}
              icon={<Heart size={20} fill={saved ? 'currentColor' : 'none'} />}
              onClick={() => setSaved(!saved)}
            />
          </div>
          <Button variant="primary">{LONG}</Button>
        </Section>

        <Section title="Xulashada">
          <SegmentedControl
            label="Nooca heshiiska"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'rent', label: 'Kiro' },
              { value: 'sale', label: 'Iib' },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((name) => (
              <Chip key={name} selected={name === category} onClick={() => setCategory(name)}>
                {name}
              </Chip>
            ))}
            <Chip selected={false} disabled>
              Hoteel
            </Chip>
          </div>
          <Checkbox defaultChecked>Alaab leh</Checkbox>
          <Checkbox disabled>Baarkin leh</Checkbox>
          <Switch defaultChecked>Ogeysiisyada</Switch>
          <Switch disabled>Farriimaha SMS</Switch>
        </Section>

        <Section title="Meelaha qoraalka">
          <TextField label="Magaca" placeholder="Tusaale: Caasha" hint="Magaca dadku arki doono." />
          <TextField label="Email" defaultValue="caasha@" error="Email-ku ma dhammaystirna." />
          <PasswordField
            label="Furaha sirta ah"
            showLabel={t('common.showPassword')}
            hideLabel={t('common.hidePassword')}
          />
          <TextField label="Koodhka hantida" value="GH-000130" disabled readOnly />
          <Select
            label="Dooro magaalo"
            options={['Garoowe', 'Muqdisho', 'Hargeysa'].map((name) => ({
              value: name,
              label: name,
            }))}
          />
        </Section>

        <Section title="Xaaladaha">
          <div className="flex flex-wrap gap-2">
            <Badge>Qabyo</Badge>
            <Badge tone="warning">Sugaya hubin</Badge>
            <Badge tone="success">La daabacay</Badge>
            <Badge tone="danger">La diiday</Badge>
          </div>
          <div role="status" className="grid gap-2">
            <span className="sr-only">{t('common.loading')}</span>
            <Skeleton className="h-24" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <EmptyState title="Hanti lama helin" icon={<SearchX size={32} aria-hidden="true" />}>
            Ka saar xulashada oo isku day mar kale.
          </EmptyState>
          <ErrorState title={t('errors.INTERNAL')} />
        </Section>

        <Section title="Daaqadaha">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setOpen('dialog')}>Fur daaqad</Button>
            <Button onClick={() => setOpen('sheet')}>Fur warqad</Button>
            <Button onClick={() => toast('Hantida waa la kaydiyey.', 'success')}>
              Muuji farriin
            </Button>
            <Button onClick={() => toast(t('errors.INTERNAL'), 'danger')}>Muuji cilad</Button>
          </div>
        </Section>

        <Section title="Raadinta">
          <Combobox
            label="Magaalada"
            placeholder="Qor magac"
            options={CITIES}
            value={city}
            onChange={setCity}
            emptyText={t('common.noMatches')}
          />
          <PriceRange
            legend="Qiimaha ($)"
            minLabel={t('common.minimum')}
            maxLabel={t('common.maximum')}
            value={price}
            onChange={setPrice}
            error={
              price.min && price.max && Number(price.min) > Number(price.max)
                ? 'Qiimaha ugu yar waa inuu ka yaraadaa kan ugu badan.'
                : undefined
            }
          />
          <OtpField label="Koodhka xaqiijinta" value={code} onChange={setCode} />
        </Section>

        <Section title="Jadwalka iyo bogagga">
          <Tabs
            label="Faahfaahinta"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'about', label: 'Ku saabsan', content: LONG },
              { value: 'plan', label: 'Naqshadda', content: 'Naqshad lama soo gelin.' },
            ]}
          />
          <Table
            caption="Hantidayda"
            rows={ROWS}
            rowKey={(row) => row.code}
            columns={[
              { key: 'code', header: 'Koodh', cell: (row) => row.code },
              { key: 'place', header: 'Xaafad', cell: (row) => row.place },
              { key: 'price', header: 'Qiime', cell: (row) => row.price },
            ]}
          />
          <Pagination
            label={t('common.pages')}
            previousLabel={t('common.previous')}
            nextLabel={t('common.next')}
            onPrevious={page > 1 ? () => setPage(page - 1) : undefined}
            onNext={page < 3 ? () => setPage(page + 1) : undefined}
          />
        </Section>

        <Section title="Qoraalka">
          <p className="text-price font-bold tabular-nums">
            $435<span className="text-label text-muted">/bil</span>
          </p>
          <p>{LONG}</p>
          <p className="text-label text-muted">400 m² · 4 qol jiif · 2 musqulood</p>
        </Section>
      </div>
      <Dialog
        open={open !== null}
        sheet={open === 'sheet'}
        title="Guri · Hodan, Garoowe"
        closeLabel={t('common.close')}
        onClose={() => setOpen(null)}
      >
        <p>$435/bil · 400 m² · 4 qol jiif</p>
      </Dialog>
    </div>
  );
}
