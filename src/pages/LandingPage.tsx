import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileText,
  GitCompareArrows,
  Home,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FAQ_ITEMS = [
  {
    q: 'Does RentSafe guarantee full security deposit recovery?',
    a: 'No. RentSafe is a documentation tool, not a legal enforcement service. It helps you keep an organized, timestamped record of observed property conditions and photos so move-in and move-out discussions stay transparent and fact-based.',
  },
  {
    q: 'What types of rental accommodations can I document?',
    a: 'You can register PG accommodations, college hostels, independent rooms, 1BHK/2BHK/3BHK apartments, and shared flats anywhere in India, with customized rooms and INR rent/deposit fields.',
  },
  {
    q: 'How are photo timestamps handled?',
    a: 'RentSafe records the server upload timestamp when a photograph is saved to Firebase and separately preserves the file last-modified metadata when available. It never claims that an upload timestamp proves when a photo was originally clicked.',
  },
  {
    q: 'Can I edit an inspection after creating it?',
    a: 'Yes, draft inspections can be saved and updated anytime as you walk through rooms. Once you finalize an inspection as Completed, the checklist becomes locked to preserve record integrity.',
  },
  {
    q: 'Who can see my property details and photographs?',
    a: 'Your records are private to your authenticated account. Firestore and Firebase Storage security rules enforce strict ownership checks so no other user can view or modify your properties, photos, or reports.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [roomImgFailed, setRoomImgFailed] = useState(false);
  const [bathImgFailed, setBathImgFailed] = useState(false);

  const primaryCtaTarget = user ? '/dashboard' : '/register';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            RentSafe
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#problem"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Problem
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Dashboard' : 'Sign In'}
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to={primaryCtaTarget}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Start Your Inspection
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-12 pb-16 sm:pt-20 sm:pb-24 px-4 sm:px-6 border-b border-slate-200 bg-slate-50/50">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-700 mb-3">
              Document Today. Protect Tomorrow.
            </p>
            <h1
              className="font-bold tracking-tight text-slate-900 leading-[1.12] mb-5"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Your Rental. Your Record. Your Protection.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed mb-8 max-w-xl">
              Document your rental property&apos;s condition, preserve photographic evidence and
              create transparent inspection reports before moving in and after moving out.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to={primaryCtaTarget}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Start Your Inspection
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                See How It Works
              </a>
            </div>
            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
              <span>Built for Indian PG, hostel &amp; flat tenants</span>
              <span aria-hidden="true">·</span>
              <span>Room-wise checklists</span>
              <span aria-hidden="true">·</span>
              <span>Downloadable PDF records</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_rental_inspection_1796361460221.jpg"
                  alt="Sunlit modern Indian rental apartment living room ready for move-in inspection"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[320px] bg-gradient-to-br from-slate-100 to-blue-50 flex flex-col items-center justify-center p-8 text-center">
                  <Home className="w-10 h-10 text-blue-700 mb-3" />
                  <p className="text-sm font-semibold text-slate-800">
                    Move-In &amp; Move-Out Condition Documentation
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* The Problem Section */}
      <section id="problem" className="py-16 sm:py-20 px-4 sm:px-6 border-b border-slate-200">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-blue-700 mb-2">The Rental Documentation Gap</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-4">
              Memory fades between move-in day and handover day.
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Across PGs, hostels, and rented flats in India, tenants routinely skip structured
              handover notes when moving in. Months later, faded wall paint, loose latches, or
              pre-existing plumbing wear can trigger avoidable security deposit disagreements.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs font-mono text-slate-500 mb-2">01 · Unrecorded Pre-Existing Wear</p>
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Scattered WhatsApp photos get lost
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Unlabeled phone gallery images without room context or notes are hard to organize
                11 months later during move-out settlement.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs font-mono text-slate-500 mb-2">02 · Missing Baseline Checklists</p>
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                No room-by-room condition baseline
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Verbal assurances about minor wall cracks, electrical sockets, or furniture wear
                rarely survive tenancy turnover.
              </p>
            </div>
            <div className="p-6 rounded-xl border border-slate-200 bg-white">
              <p className="text-xs font-mono text-slate-500 mb-2">03 · Subjective Handover Reviews</p>
              <h3 className="text-base font-semibold text-slate-900 mb-2">
                Hard to compare initial vs final state
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Without side-by-side records, both tenants and property managers lack an objective
                reference of what changed during the stay.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How RentSafe Works + 3-Step Process */}
      <section id="how-it-works" className="py-16 sm:py-20 px-4 sm:px-6 bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-blue-700 mb-2">Three-Step Process</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-4">
              How RentSafe documents your tenancy from day one.
            </h2>
          </div>

          <div className="grid lg:grid-cols-3 gap-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700 mb-3">01. Register Property</p>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Save flat, PG, or hostel details
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-5">
                  Record your property address, room number, move-in date, optional landlord name,
                  monthly rent, and security deposit in INR.
                </p>
              </div>
              <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
                {!roomImgFailed ? (
                  <img
                    src="/src/assets/images/feature_room_evidence_1796361460305.jpg"
                    alt="Furnished rental bedroom and study desk prepared for checklist inspection"
                    referrerPolicy="no-referrer"
                    onError={() => setRoomImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <ClipboardCheck className="w-8 h-8" />
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700 mb-3">
                  02. Inspect Rooms &amp; Upload Photos
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Complete structured checklists
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-5">
                  Rate walls, doors, furniture, electrical fittings, flooring, and plumbing across
                  every room. Attach tagged JPEG, PNG, or WebP evidence with descriptions.
                </p>
              </div>
              <div className="rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
                {!bathImgFailed ? (
                  <img
                    src="/src/assets/images/feature_bathroom_plumbing_1796361460438.jpg"
                    alt="Clean bathroom vanity and chrome plumbing fixtures documented for inspection"
                    referrerPolicy="no-referrer"
                    onError={() => setBathImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <Camera className="w-8 h-8" />
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700 mb-3">
                  03. Compare &amp; Export PDF
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Review move-in vs move-out side by side
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-5">
                  Download clean PDF inspection reports with embedded photos and timestamps, and
                  compare initial and final records with manual tenant explanations.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-800">Sample Comparison Row</span>
                  <span className="font-mono text-slate-500">Bedroom 1</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Walls and Paint</span>
                    <span className="font-medium text-amber-700">Minor Damage (Move-In)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Move-Out Status</span>
                    <span className="font-medium text-emerald-700">No reported change</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 text-slate-500">
                    Note: Hairline crack near window recorded at move-in.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="features" className="py-16 sm:py-20 px-4 sm:px-6 border-b border-slate-200">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-blue-700 mb-2">Core Capabilities</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Built for practical tenant workflows.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: ClipboardCheck,
                title: '7-Category Room Checklists',
                desc: 'Evaluate Walls & Paint, Doors & Windows, Furniture, Electrical Fittings, Floor & Ceiling, Bathroom & Plumbing, and Other items.',
              },
              {
                icon: Camera,
                title: 'Tagged Photo Evidence',
                desc: 'Upload JPEG, PNG, or WebP images or capture directly from mobile cameras, linked to the exact room, category, and inspection.',
              },
              {
                icon: FileText,
                title: 'Instant PDF Reports',
                desc: 'Preview, download, and regenerate formatted PDF reports containing property metadata, checklist ratings, photos, and disclaimers.',
              },
              {
                icon: GitCompareArrows,
                title: 'Move-In vs Move-Out Diff',
                desc: 'View initial and final inspection results side by side with clear change indicators and space for tenant explanations.',
              },
              {
                icon: ShieldCheck,
                title: 'Tamper-Evident Finalization',
                desc: 'Edit drafts freely while inspecting; lock completed inspection records to preserve an unaltered historical baseline.',
              },
              {
                icon: CheckCircle2,
                title: 'Chronological Condition History',
                desc: 'Track every move-in and move-out record, photo count, and report download per property in one timeline.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-6 rounded-xl border border-slate-200 bg-white">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mb-2">{feat.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits for Tenants */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 bg-slate-900 text-white">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-blue-300 mb-2">Designed for Tenants in India</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-4">
              Clear records for every type of rented stay.
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
              Whether you are moving into a hostel room for a semester or signing an 11-month
              apartment lease, organized records keep expectations clear on both sides.
            </p>
            <Link
              to={primaryCtaTarget}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors"
            >
              Create Your First Property Record
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
            {[
              {
                role: 'College Students & Hostelers',
                detail: 'Document desk, cupboard, and room paint conditions at semester check-in.',
              },
              {
                role: 'PG Residents',
                detail: 'Record shared and attached bathroom fixtures plus bed/mattress condition.',
              },
              {
                role: 'Working Professionals',
                detail: 'Keep formal PDF records for furnished 1BHK/2BHK leases and security deposits.',
              },
              {
                role: 'Shared Flat Tenants',
                detail: 'Separate personal bedroom records from common living and kitchen areas.',
              },
            ].map((item) => (
              <div
                key={item.role}
                className="p-5 rounded-xl bg-slate-800/80 border border-slate-700"
              >
                <h3 className="text-sm font-semibold text-white mb-1.5">{item.role}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 sm:py-20 px-4 sm:px-6 border-b border-slate-200">
        <div className="max-w-3xl mx-auto">
          <div className="mb-10">
            <p className="text-sm font-semibold text-blue-700 mb-2">Frequently Asked Questions</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Straightforward answers about how RentSafe works.
            </h2>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm sm:text-base font-semibold text-slate-900">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-50 py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold text-slate-900">RentSafe</p>
            <p className="text-xs text-slate-500 mt-1">
              Document Today. Protect Tomorrow. · User-generated property condition records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <a href="#problem" className="hover:text-slate-900">
              Problem
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <Link to="/login" className="hover:text-slate-900">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-slate-900">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
