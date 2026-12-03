CREATE TABLE `company_audit` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`action` varchar(64) NOT NULL,
	`details` text NOT NULL,
	`createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `company_audit_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `company_departments` (
	`id` varchar(32) NOT NULL,
	`name` varchar(160) NOT NULL,
	`description` text NOT NULL,
	`employeeIds` json NOT NULL,
	`sortOrder` int NOT NULL,
	CONSTRAINT `company_departments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `company_employees` (
	`id` varchar(32) NOT NULL,
	`name` varchar(160) NOT NULL,
	`role` varchar(160) NOT NULL,
	`departmentId` varchar(32) NOT NULL,
	`specialty` text NOT NULL,
	`personality` text NOT NULL,
	`tasks` json NOT NULL,
	`initials` varchar(8) NOT NULL,
	`color` varchar(24) NOT NULL,
	`sortOrder` int NOT NULL,
	CONSTRAINT `company_employees_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `company_messages` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`employeeId` varchar(32),
	`role` enum('user','assistant') NOT NULL,
	`content` text NOT NULL,
	`createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `company_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `company_seed_versions` (
	`version` int NOT NULL,
	`completedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `company_seed_versions_version` PRIMARY KEY(`version`)
);
--> statement-breakpoint
CREATE TABLE `company_settings` (
	`id` int NOT NULL,
	`ownerOpenId` varchar(64),
	`activationHash` varchar(64),
	`stopped` boolean NOT NULL DEFAULT false,
	`gatewayEnabled` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `company_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `company_audit_user_idx` ON `company_audit` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `company_messages_context_idx` ON `company_messages` (`userId`,`employeeId`,`createdAt`);