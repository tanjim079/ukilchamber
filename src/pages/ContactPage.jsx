import {
    MapPinIcon,
    EnvelopeIcon,
    PhoneIcon,
    PaperAirplaneIcon,
} from '@heroicons/react/24/outline';
import StatusMessage from '../components/common/StatusMessage';
import { useTranslation } from '../hooks/useTranslation';

const ContactPage = () => {
    const { t } = useTranslation();

    const contactInfo = {
        email: 'ukilchambers@gmail.com',
        facebook: 'https://www.facebook.com/profile.php?id=61573513772371',
        address: 'Bangladesh, Rajshahi, Bangladesh, 6204', // Placeholder; update with your actual address
        phone: '+880 1609-812584', // Placeholder; update with your actual phone number
    };

    return (
        <div className="container mx-auto px-4 py-12">
            <div className="max-w-4xl mx-auto">
                {/* Header */}
                <div className="text-center mb-12">
                    <h1 className="text-4xl font-extrabold text-gray-900 mb-4">Contact Us</h1>
                    <p className="text-lg text-gray-600 mb-6">
                        We’d love to hear from you. Reach out for any inquiries or support.
                    </p>
                </div>

                {/* Contact Grid */}
                <div className="grid md:grid-cols-2 gap-12 mb-12">
                    {/* Contact Info */}
                    <div className="bg-white rounded-lg shadow-md p-6 border border-gray-100">
                        <h2 className="text-2xl font-semibold text-gray-900 mb-6">Get in Touch</h2>
                        <div className="space-y-6">
                            <div className="flex items-start gap-4">
                                <MapPinIcon className="h-6 w-6 text-blue-600 mt-1" />
                                <div>
                                    <h3 className="text-lg font-medium text-gray-900">Our Location</h3>
                                    <p className="text-gray-600">{contactInfo.address}</p>
                                </div>
                            </div>

                            <div className="flex items-start gap-4">
                                <EnvelopeIcon className="h-6 w-6 text-blue-600 mt-1" />
                                <div>
                                    <h3 className="text-lg font-medium text-gray-900">Email Us</h3>
                                    <a
                                        href={`mailto:${contactInfo.email}`}
                                        className="text-blue-600 hover:underline transition duration-150"
                                    >
                                        {contactInfo.email}
                                    </a>
                                </div>
                            </div>

                            <div className="flex items-start gap-4">
                                <PhoneIcon className="h-6 w-6 text-blue-600 mt-1" />
                                <div>
                                    <h3 className="text-lg font-medium text-gray-900">Call Us</h3>
                                    <p className="text-gray-600">{contactInfo.phone}</p>
                                </div>
                            </div>

                            <div className="flex items-start gap-4">
                                <FacebookIcon className="h-6 w-6 text-blue-600 mt-1" />
                                <div>
                                    <h3 className="text-lg font-medium text-gray-900">Follow Us</h3>
                                    <a
                                        href={contactInfo.facebook}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 hover:underline transition duration-150"
                                    >
                                        Facebook Page
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Contact Form */}
                    <div className="bg-white rounded-lg shadow-md p-6 border border-gray-100">
                        <h2 className="text-2xl font-semibold text-gray-900 mb-6">Send Us a Message</h2>
                        {/* Messages have nowhere to go yet, so the form must not accept any. */}
                        <StatusMessage type="info" className="mb-6">{t('contactFormUnavailable')}</StatusMessage>
                        <fieldset disabled className="space-y-6 opacity-60">
                            <div>
                                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                                    Name
                                </label>
                                <input
                                    type="text"
                                    id="name"
                                    name="name"
                                    className="w-full px-4 py-3 border rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none transition duration-150 cursor-not-allowed"
                                    placeholder="Your full name"
                                />
                            </div>

                            <div>
                                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                                    Email
                                </label>
                                <input
                                    type="email"
                                    id="email"
                                    name="email"
                                    className="w-full px-4 py-3 border rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none transition duration-150 cursor-not-allowed"
                                    placeholder="your@email.com"
                                />
                            </div>

                            <div>
                                <label htmlFor="subject" className="block text-sm font-medium text-gray-700 mb-1">
                                    Subject
                                </label>
                                <input
                                    type="text"
                                    id="subject"
                                    name="subject"
                                    className="w-full px-4 py-3 border rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none transition duration-150 cursor-not-allowed"
                                    placeholder="Reason for contact"
                                />
                            </div>

                            <div>
                                <label htmlFor="message" className="block text-sm font-medium text-gray-700 mb-1">
                                    Message
                                </label>
                                <textarea
                                    id="message"
                                    name="message"
                                    rows={4}
                                    className="w-full px-4 py-3 border rounded-lg border-gray-300 focus:ring-2 focus:ring-blue-500 focus:outline-none transition duration-150 cursor-not-allowed"
                                    placeholder="Your message here..."
                                />
                            </div>

                            <button
                                type="button"
                                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg shadow-md cursor-not-allowed"
                            >
                                Send Message
                                <PaperAirplaneIcon className="h-5 w-5 ml-2 inline" />
                            </button>
                        </fieldset>
                    </div>
                </div>

                {/* Map (Placeholder) */}
                <div className="mt-12 bg-white rounded-lg shadow-md p-6 border border-gray-100">
                    <h2 className="text-2xl font-semibold text-gray-900 mb-6">Our Location</h2>
                    <div className="h-64 rounded-lg overflow-hidden">
                        {/* Replace with an actual map (e.g., Google Maps, Leaflet) */}
                        <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-500">
                            Map Placeholder (Integrate Google Maps or similar here)
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// Custom Icon Component (since FacebookIcon isn't in Heroicons)
const FacebookIcon = (props) => (
    <svg
        {...props}
        fill="currentColor"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
    >
        <path d="M12 2.04C6.5 2.04 2 6.53 2 12.06c0 5.53 4.5 10.02 10 10.02s10-4.49 10-10.02c0-5.53-4.5-10.02-10-10.02zm4.14 7.71h-2.14c-.14 0-.28.02-.42.06v-2.2c.14-.02.28-.04.42-.04h1.72c.42 0 .76.34.76.76v2.42zm-2.14 6.46h-2.28V12.3h2.28v3.91zm-1.14-5.37h-.43c-.42 0-.76-.34-.76-.76s.34-.76.76-.76h.43c.42 0 .76.34.76.76s-.34.76-.76.76z" />
    </svg>
);

export default ContactPage;
