(function (global) {
    'use strict';

    const app = (global.ResumeApp = global.ResumeApp || {});

    app.cloneData = function cloneData(obj) {
        return JSON.parse(JSON.stringify(obj));
    };

    app.DEFAULT_RESUME = {
        schemaVersion: 5,
        settings: {
            template: 'modern',
            showRoleTitle: false,
            blueSectionHeadings: true,
            density: 'normal'
        },
        basics: {
            name: 'SRI DATTA SIDHARDHA KONDETI',
            role: 'DevOps Engineer',
            contactRows: [
                [
                    {
                        field: 'phone',
                        text: '+91 9100934066',
                        href: null,
                        itemprop: 'telephone',
                        ariaLabel: 'Phone number'
                    },
                    {
                        field: 'email',
                        text: 'sridatta.k99@gmail.com',
                        href: null,
                        itemprop: 'email',
                        ariaLabel: 'Email'
                    },
                    {
                        field: 'github',
                        text: 'github.com/siddu-k',
                        href: 'https://github.com/siddu-k',
                        itemprop: null,
                        ariaLabel: 'GitHub profile'
                    },
                    {
                        field: 'portfolio',
                        text: 'siddu.pages.dev',
                        href: 'https://siddu.pages.dev/',
                        itemprop: null,
                        ariaLabel: 'Portfolio website'
                    }
                ],
                [
                    {
                        field: 'location',
                        text: 'Andhra Pradesh, Kakinada',
                        href: null,
                        itemprop: 'address',
                        ariaLabel: 'Location'
                    },
                    {
                        field: 'linkedin',
                        text: 'linkedin.com/in/ksridatta',
                        href: 'https://www.linkedin.com/in/ksridatta/',
                        itemprop: 'url',
                        ariaLabel: 'LinkedIn profile'
                    }
                ]
            ]
        },
        sections: [
            {
                id: 'summary',
                type: 'summary',
                title: 'Summary',
                visible: false,
                content:
                    'Results-driven DevOps Engineer with hands-on internship and project experience automating AWS cloud infrastructure, Docker containerization, and CI/CD pipelines. Proficient in Python, Linux administration, GitHub Actions, Jenkins, Nginx, and observability using Prometheus and Grafana. Seeking an entry-level DevOps or Cloud Engineering role to build secure, scalable, and highly available production systems.'
            },
            {
                id: 'skills',
                type: 'skills',
                title: 'Skills',
                visible: true,
                items: [
                    {
                        label: 'Programming & CS:',
                        value: 'Python, SQL, Data Structures & Algorithms (Python), HTML/CSS'
                    },
                    {
                        label: 'Cloud Technologies:',
                        value: 'AWS (EC2, S3, Lambda, DynamoDB)'
                    },
                    {
                        label: 'DevOps & Infrastructure:',
                        value: 'Docker, Jenkins, Nginx, Linux'
                    },
                    {
                        label: 'Monitoring, Version Control & APIs:',
                        value: 'Prometheus, Grafana, REST APIs, Git, GitHub'
                    }
                ]
            },
            {
                id: 'experience',
                type: 'experience',
                title: 'Experience',
                visible: true,
                items: [
                    {
                        title: 'Cloud DevOps Intern | Datavalley Inc',
                        dates: '5 Apr 2026 - 4 Jul 2026',
                        bullets: [
                            'Completed structured, hands-on training in cloud computing and DevOps through practical assignments.',
                            'Worked with AWS services, Linux administration, Git, Docker, and CI/CD concepts.',
                            'Applied cloud architecture, containerization, and deployment automation skills to real-world use cases.'
                        ]
                    }
                ]
            },
            {
                id: 'projects',
                type: 'projects',
                title: 'Projects',
                visible: true,
                items: [
                    {
                        name: 'Satey | Voice-Activated Emergency Alert System',
                        stack: 'Kotlin · Android · FastAPI · Vosk · AWS Lambda · DynamoDB · Firebase Cloud Messaging',
                        linkLabel: 'GitHub',
                        linkHref: 'https://github.com/siddu-k/satey_wings',
                        bullets: [
                            'Added offline wake-word detection with Vosk so users could trigger emergency alerts by voice.',
                            'Used AWS Lambda and DynamoDB to process live location and sensor data.',
                            'Added location tracking, fall detection, calls and messages, and photo capture; sent alerts to multiple devices with Firebase Cloud Messaging.'
                        ]
                    },
                    {
                        name: 'ESP32 Rover | Computer Vision and Navigation',
                        stack: 'ESP32 · Sensors · Wi-Fi · Flask REST API · MiDaS · DeepFace · PostgreSQL',
                        linkLabel: 'GitHub',
                        linkHref: 'https://github.com/siddu-k/ATLAS_app_1',
                        bullets: [
                            'Built an ESP32 rover with PWM motor control, compass navigation, sensors, and Wi-Fi-based control, connected to a multithreaded Flask REST API.',
                            'Used MiDaS for monocular depth estimation, DeepFace for person identification, and OpenCV for object identification, path planning, and target tracking.',
                            'Built an HTML/CSS/JavaScript dashboard showing RGB and depth video with navigation metrics, and used PostgreSQL for remote configuration.'
                        ]
                    },
                    {
                        name: 'VidShare | Video Platform',
                        stack: 'FastAPI · PostgreSQL · Docker · AWS · GitHub Actions · Trivy · Prometheus · Grafana · Linux',
                        linkLabel: 'GitHub',
                        linkHref: 'https://github.com/siddu-k/VidShare',
                        bullets: [
                            'Built a video platform with FastAPI and PostgreSQL, then packaged it with Docker and Docker Compose for AWS deployment.',
                            'Configured a GitHub Actions CI/CD workflow to run Pytest and Flake8 and set up an Nginx reverse proxy.',
                            'Added Trivy, Gitleaks, ZAP, and Nmap security scans and Prometheus and Grafana monitoring on Ubuntu Linux.'
                        ]
                    }
                ]
            },
            {
                id: 'achievements',
                type: 'achievements',
                title: 'Achievements',
                visible: true,
                items: [
                    {
                        bullets: [
                            'Selected by AWS as Student Builder Group Leader; built a community of 500+ members.',
                            'Served as a Project Admin and Mentor for GirlScript Summer of Code, guiding open-source contributors.',
                            'Received an 80% scholarship for the HEProAI DevOps Fellowship in AI Product Development.',
                            'Open-sourced <a href="https://github.com/siddu-k/bashmanager" class="print-visible highlight-link" contenteditable="false" target="_blank" rel="noopener noreferrer">BashManager</a> on GitHub; the repository has 45 forks and 8 stars.',
                            'Selected as a Google Student Ambassador for 2026.'
                        ]
                    }
                ]
            },
            {
                id: 'certifications',
                type: 'certifications',
                title: 'Certifications',
                visible: true,
                items: [
                    '<b>OCI AI Foundations Associate</b> | Oracle, 2025',
                    '<b>AWS Cloud Practitioner Essentials</b> | AWS, 2025',
                    '<b>AWS Cloud Security Foundations</b> | AWS, 2026',
                    '<b>Network Security</b> | ISC2, 2026'
                ]
            },
            {
                id: 'education',
                type: 'education',
                title: 'Education',
                visible: true,
                items: [
                    {
                        degree: 'B.Tech in Computer Science and Engineering',
                        date: 'Expected July 2028',
                        institution: 'Pydah College of Engineering',
                        score: 'CGPA: 8.5'
                    }
                ]
            },
            {
                id: 'languages',
                type: 'text',
                title: 'Languages Known',
                visible: false,
                content: 'English (Professional), Hindi (Conversational), Telugu (Native)'
            }
        ]
    };

    app.ITEM_TEMPLATES = {
        skills: {
            label: 'New Category:',
            value: 'Add skills here'
        },
        experience: {
            title: 'Role | Company Name',
            dates: 'Month YYYY - Month YYYY',
            bullets: ['Describe your impact and key responsibilities.']
        },
        projects: {
            name: 'Project Name | Short Subtitle',
            stack: 'Tech 1 · Tech 2 · Tech 3',
            linkLabel: 'GitHub',
            linkHref: '#',
            bullets: ['Describe what you built and the measurable outcome.']
        },
        achievements: {
            bullets: ['New achievement...']
        },
        certifications: '<b>Certification Name</b> | Issuer, YYYY',
        education: {
            degree: 'Degree Name',
            date: 'Expected Month YYYY',
            institution: 'Institution Name',
            score: 'CGPA: X.X'
        }
    };

    app.SUMMARY_SECTION_TEMPLATE = {
        id: 'summary',
        type: 'summary',
        title: 'Summary',
        visible: true,
        content:
            'Results-driven DevOps Engineer with hands-on internship and project experience automating AWS cloud infrastructure, Docker containerization, and CI/CD pipelines. Proficient in Python, Linux administration, GitHub Actions, Jenkins, Nginx, and observability using Prometheus and Grafana. Seeking an entry-level DevOps or Cloud Engineering role to build secure, scalable, and highly available production systems.'
    };
})(window);
