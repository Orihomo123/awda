const { Client, ActivityType, SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const express = require('express'); // Required for Render hosting

// ==========================================
//          RENDER WEB SERVER ALIVELINE
// ==========================================
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
    res.send('Bot is online and running on Render!');
});

app.listen(PORT, () => {
    console.log(`Web server is listening on port ${PORT}`);
});

// ==========================================
//               DISCORD CLIENT
// ==========================================
const client = new Client({ 
    intents: 33111 // Explicit combination covering: Guilds, GuildMembers, GuildBans, GuildChannels, GuildMessages, and MessageContent
});

// --- CONFIGURATION (Role IDs & Log Channel) ---
const REQUIRED_ROLES = {
    MUTE: '1515350792440254655', 
    KICK: '1515360717845299263', 
    BAN:  '1516882266125500468'  
};

const LOG_CHANNEL_ID = '1515500872053030942'; 

client.once('ready', async (c) => {
    console.log(`Ready! Logged in as ${c.user.tag}`);

    client.user.setActivity({
        name: "Gardener's Life Coming Soon On Roblox 🏝️",
        type: ActivityType.Playing
    });

    // --- REGISTER SLASH COMMANDS ---
    const commands = [
        new SlashCommandBuilder()
            .setName('kick')
            .setDescription('Kick a user from the server')
            .addUserOption(option => option.setName('user').setDescription('The user to kick').setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription('Reason for the kick').setRequired(false)),

        new SlashCommandBuilder()
            .setName('mute')
            .setDescription('Timeout/Mute a user')
            .addUserOption(option => option.setName('user').setDescription('The user to mute').setRequired(true))
            .addStringOption(option => option.setName('time').setDescription('Duration (e.g., 10s, 5m, 2h, 7d)').setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription('Reason for the mute').setRequired(false)),

        new SlashCommandBuilder()
            .setName('ban')
            .setDescription('Ban a user from the server')
            .addUserOption(option => option.setName('user').setDescription('The user to ban').setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription('Reason for the ban').setRequired(false))
    ];

    try {
        await client.application.commands.set(commands);
        console.log('Successfully registered application commands.');
    } catch (error) {
        console.error('Error registering commands:', error);
    }
});

// --- HELPER FUNCTION TO PARSE TIME (s, m, h, d) ---
function parseDuration(timeStr) {
    const regex = /^(\d+)([smhd])$/i;
    const match = timeStr.match(regex);
    if (!match) return null;

    const value = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();

    switch (unit) {
        case 's': return { ms: value * 1000, label: `${value} second${value === 1 ? '' : 's'}` };
        case 'm': return { ms: value * 60 * 1000, label: `${value} minute${value === 1 ? '' : 's'}` };
        case 'h': return { ms: value * 60 * 60 * 1000, label: `${value} hour${value === 1 ? '' : 's'}` };
        case 'd': return { ms: value * 24 * 60 * 60 * 1000, label: `${value} day${value === 1 ? '' : 's'}` };
        default: return null;
    }
}

// --- UNIVERSAL LOGGING HELPER FUNCTION ---
function sendUniversalLog(guild, title, fields, color = '#2ecc71') {
    const logChannel = guild.channels.cache.get(LOG_CHANNEL_ID);
    if (!logChannel) return;

    const logEmbed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .addFields(fields)
        .setTimestamp();

    logChannel.send({ embeds: [logEmbed] }).catch(err => console.error("Could not send log:", err));
}

// ==========================================
//             FULL SERVER LOGS
// ==========================================

client.on('messageDelete', async (message) => {
    if (message.partial || message.author?.bot) return;
    sendUniversalLog(message.guild, '🗑️ Message Deleted', [
        { name: 'Author', value: `${message.author} (${message.author.tag})`, inline: true },
        { name: 'Channel', value: `${message.channel}`, inline: true },
        { name: 'Content', value: message.content || '*None (Could be an embed or attachment)*' }
    ], '#e74c3c');
});

client.on('messageUpdate', async (oldMessage, newMessage) => {
    if (oldMessage.partial || oldMessage.author?.bot || oldMessage.content === newMessage.content) return;
    sendUniversalLog(oldMessage.guild, '✏️ Message Edited', [
        { name: 'Author', value: `${oldMessage.author} (${oldMessage.author.tag})`, inline: true },
        { name: 'Channel', value: `${oldMessage.channel}`, inline: true },
        { name: 'Before', value: oldMessage.content || '*Unknown*' },
        { name: 'After', value: newMessage.content || '*Unknown*' }
    ], '#3498db');
});

client.on('guildMemberAdd', async (member) => {
    sendUniversalLog(member.guild, '📥 Member Joined', [
        { name: 'User', value: `${member} (${member.user.tag})`, inline: true },
        { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
    ], '#2ecc71');
});

client.on('guildMemberRemove', async (member) => {
    sendUniversalLog(member.guild, '📤 Member Left', [
        { name: 'User', value: `${member} (${member.user.tag})`, inline: true }
    ], '#e67e22');
});

client.on('channelCreate', async (channel) => {
    if (!channel.guild) return;
    sendUniversalLog(channel.guild, '🆕 Channel Created', [
        { name: 'Name', value: `${channel.name}`, inline: true },
        { name: 'Type', value: `${channel.type}`, inline: true }
    ], '#2ecc71');
});

client.on('channelDelete', async (channel) => {
    if (!channel.guild) return;
    sendUniversalLog(channel.guild, '❌ Channel Deleted', [
        { name: 'Name', value: `${channel.name}`, inline: true }
    ], '#e74c3c');
});

// ==========================================
//         COMMAND INTERACTION HANDLER
// ==========================================
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName, member, guild, options } = interaction;
    const targetUser = options.getUser('user');
    const reason = options.getString('reason') || 'No reason provided';

    let targetMember;
    try {
        targetMember = await guild.members.fetch(targetUser.id);
    } catch (e) {
        sendUniversalLog(guild, '⚠️ Command Failure', [{ name: 'Details', value: `/${commandName} failed because target user is not in the server.` }], '#e67e22');
        return interaction.reply({ content: "❌ That user doesn't seem to be in this server.", ephemeral: true });
    }

    if (targetUser.id === member.id) {
        sendUniversalLog(guild, '⚠️ Command Failure', [{ name: 'Details', value: `${member.user.tag} tried to use /${commandName} on themselves.` }], '#e67e22');
        return interaction.reply({ content: "❌ You cannot use this command on yourself!", ephemeral: true });
    }

    const hasRequiredRoleOrHigher = (memberToCheck, requiredRoleId) => {
        const requiredRole = guild.roles.cache.get(requiredRoleId);
        if (!requiredRole) return false;
        return memberToCheck.roles.highest.position >= requiredRole.position;
    };

    const isHierarchyValid = (moderator, target) => {
        return moderator.roles.highest.position > target.roles.highest.position;
    };

    if (commandName === 'kick') {
        if (!hasRequiredRoleOrHigher(member, REQUIRED_ROLES.KICK)) {
            sendUniversalLog(guild, '⚠️ Command Failure', [{ name: 'Details', value: `${member.user.tag} lacked permissions for /kick.` }], '#e67e22');
            return interaction.reply({ content: "❌ You don't have the required role hierarchy to use this command.", ephemeral: true });
        }
        if (!isHierarchyValid(member, targetMember)) {
            sendUniversalLog(guild, '⚠️ Command Failure', [{ name: 'Details', value: `${member.user.tag} tried to kick equal/higher role player ${targetUser.tag}.` }], '#e67e22');
            return interaction.reply({ content: "❌ You cannot perform moderation actions on someone with an equal or higher role than you!", ephemeral: true });
        }
        if (!targetMember.kickable) {
            return interaction.reply({ content: "❌ I cannot kick this user. They might have a higher role than the bot.", ephemeral: true });
        }

        await targetMember.kick(reason);

        const kickEmbed = new EmbedBuilder()
            .setColor('#2ecc71')
            .setTitle('📥 User Kicked')
            .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
            .addFields(
                { name: 'Target User', value: `${targetUser} (${targetUser.tag})`, inline: true },
                { name: 'Moderator', value: `${interaction.user}`, inline: true },
                { name: 'Reason', value: reason }
            );

        await interaction.reply({ embeds: [kickEmbed] });
        sendUniversalLog(guild, '📥 Log: User Kicked', [
            { name: 'Target', value: `${targetUser.tag}` },
            { name: 'Moderator', value: `${member.user.tag}` },
            { name: 'Reason', value: reason }
        ], '#2ecc71');
        return;
    }

    if (commandName === 'mute') {
        const timeInput = options.getString('time');
        const parsedTime = parseDuration(timeInput);

        if (!parsedTime) {
            return interaction.reply({ content: "❌ Invalid time format!", ephemeral: true });
        }
        if (parsedTime.ms > 2419200000) {
            return interaction.reply({ content: "❌ Timeouts cannot exceed 28 days.", ephemeral: true });
        }
        if (!hasRequiredRoleOrHigher(member, REQUIRED_ROLES.MUTE)) {
            return interaction.reply({ content: "❌ You don't have the required role hierarchy to use this command.", ephemeral: true });
        }
        if (!isHierarchyValid(member, targetMember)) {
            return interaction.reply({ content: "❌ You cannot perform moderation actions on someone with an equal or higher role than you!", ephemeral: true });
        }
        if (!targetMember.moderatable) {
            return interaction.reply({ content: "❌ I cannot mute this user.", ephemeral: true });
        }

        await targetMember.timeout(parsedTime.ms, reason);

        const muteEmbed = new EmbedBuilder()
            .setColor('#2ecc71')
            .setTitle('🔇 User Muted')
            .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
            .addFields(
                { name: 'Target User', value: `${targetUser} (${targetUser.tag})`, inline: true },
                { name: 'Moderator', value: `${interaction.user}`, inline: true },
                { name: 'Duration', value: parsedTime.label, inline: true },
                { name: 'Reason', value: reason }
            );

        await interaction.reply({ embeds: [muteEmbed] });
        sendUniversalLog(guild, '🔇 Log: User Muted', [
            { name: 'Target', value: `${targetUser.tag}` },
            { name: 'Moderator', value: `${member.user.tag}` },
            { name: 'Duration', value: parsedTime.label },
            { name: 'Reason', value: reason }
        ], '#2ecc71');
        return;
    }

    if (commandName === 'ban') {
        if (!hasRequiredRoleOrHigher(member, REQUIRED_ROLES.BAN)) {
            return interaction.reply({ content: "❌ You don't have the required role hierarchy to use this command.", ephemeral: true });
        }
        if (!isHierarchyValid(member, targetMember)) {
            return interaction.reply({ content: "❌ You cannot perform moderation actions on someone with an equal or higher role than you!", ephemeral: true });
        }
        if (!targetMember.bannable) {
            return interaction.reply({ content: "❌ I cannot ban this user.", ephemeral: true });
        }

        await targetMember.ban({ reason: reason });

        const banEmbed = new EmbedBuilder()
            .setColor('#2ecc71')
            .setTitle('🔨 User Banned')
            .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
            .addFields(
                { name: 'Target User', value: `${targetUser} (${targetUser.tag})`, inline: true },
                { name: 'Moderator', value: `${interaction.user}`, inline: true },
                { name: 'Reason', value: reason }
            );

        await interaction.reply({ embeds: [banEmbed] });
        sendUniversalLog(guild, '🔨 Log: User Banned', [
            { name: 'Target', value: `${targetUser.tag}` },
            { name: 'Moderator', value: `${member.user.tag}` },
            { name: 'Reason', value: reason }
        ], '#2ecc71');
        return;
    }
});

// Using secure environment variable for Render
client.login(process.env.DISCORD_TOKEN);
