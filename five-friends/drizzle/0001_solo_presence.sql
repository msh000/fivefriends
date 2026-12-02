CREATE TABLE `solo_presence` (
	`session` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`avatar` integer NOT NULL,
	`seen` integer NOT NULL
);
