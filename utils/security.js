const crypto = require('crypto');

// Security utility functions
class SecurityUtils {
  
  // Generate secure random tokens
  static generateSecureToken(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  // Hash sensitive data (for logging purposes, not passwords)
  static hashForLogging(data) {
    return crypto.createHash('sha256').update(data).digest('hex').substring(0, 8);
  }

  // Validate and sanitize file uploads (if implemented later)
  static validateFileUpload(file, allowedTypes = [], maxSize = 5 * 1024 * 1024) {
    const errors = [];

    if (!file) {
      errors.push('No file provided');
      return { valid: false, errors };
    }

    // Check file size
    if (file.size > maxSize) {
      errors.push(`File size exceeds limit of ${maxSize / (1024 * 1024)}MB`);
    }

    // Check file type
    if (allowedTypes.length > 0 && !allowedTypes.includes(file.mimetype)) {
      errors.push(`File type ${file.mimetype} not allowed`);
    }

    // Check for potentially dangerous file extensions
    const dangerousExtensions = ['.exe', '.bat', '.cmd', '.scr', '.pif', '.com', '.js', '.jar'];
    const fileExtension = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
    
    if (dangerousExtensions.includes(fileExtension)) {
      errors.push('File type not allowed for security reasons');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  // IP address validation and normalization
  static normalizeIP(req) {
    // Handle various proxy headers
    const forwarded = req.headers['x-forwarded-for'];
    const realIP = req.headers['x-real-ip'];
    const clientIP = req.connection.remoteAddress || req.socket.remoteAddress;

    let ip = clientIP;

    if (forwarded) {
      // X-Forwarded-For can contain multiple IPs, take the first one
      ip = forwarded.split(',')[0].trim();
    } else if (realIP) {
      ip = realIP;
    }

    // Remove IPv6 prefix if present
    if (ip && ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }

    return ip || 'unknown';
  }

  // Check if request is from a suspicious source
  static isSuspiciousRequest(req) {
    const suspiciousPatterns = [
      // Common attack patterns in URLs
      /\.\./,  // Directory traversal
      /<script/i,  // XSS attempts
      /union.*select/i,  // SQL injection
      /javascript:/i,  // JavaScript protocol
      /vbscript:/i,  // VBScript protocol
      /onload=/i,  // Event handlers
      /onerror=/i,
      /onclick=/i
    ];

    const url = req.originalUrl || req.url;
    const userAgent = req.headers['user-agent'] || '';

    // Check URL for suspicious patterns
    for (const pattern of suspiciousPatterns) {
      if (pattern.test(url)) {
        return true;
      }
    }

    // Check for suspicious user agents
    const suspiciousUserAgents = [
      /sqlmap/i,
      /nikto/i,
      /nessus/i,
      /burp/i,
      /nmap/i,
      /masscan/i
    ];

    for (const pattern of suspiciousUserAgents) {
      if (pattern.test(userAgent)) {
        return true;
      }
    }

    return false;
  }

  // Generate Content Security Policy nonce
  static generateCSPNonce() {
    return crypto.randomBytes(16).toString('base64');
  }

  // Validate origin header
  static validateOrigin(origin, allowedOrigins) {
    if (!origin) return false;
    
    // Exact match
    if (allowedOrigins.includes(origin)) {
      return true;
    }

    // Check for subdomain matches (if configured)
    for (const allowed of allowedOrigins) {
      if (allowed.startsWith('*.')) {
        const domain = allowed.substring(2);
        if (origin.endsWith(domain)) {
          return true;
        }
      }
    }

    return false;
  }

  // Security headers middleware
  static securityHeadersMiddleware() {
    return (req, res, next) => {
      // Add security headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-XSS-Protection', '1; mode=block');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
      
      // Remove server information
      res.removeHeader('X-Powered-By');
      
      next();
    };
  }

  // Request logging for security monitoring
  static securityLogger(req, res, next) {
    const startTime = Date.now();
    const ip = SecurityUtils.normalizeIP(req);
    const userAgent = req.headers['user-agent'] || 'unknown';
    const method = req.method;
    const url = req.originalUrl || req.url;

    // Log suspicious requests
    if (SecurityUtils.isSuspiciousRequest(req)) {
      console.warn('Suspicious request detected:', {
        ip: SecurityUtils.hashForLogging(ip),
        method,
        url,
        userAgent: SecurityUtils.hashForLogging(userAgent),
        timestamp: new Date().toISOString()
      });
    }

    // Log all requests in production for security monitoring
    if (process.env.NODE_ENV === 'production') {
      res.on('finish', () => {
        const duration = Date.now() - startTime;
        const logData = {
          ip: SecurityUtils.hashForLogging(ip),
          method,
          url,
          status: res.statusCode,
          duration,
          timestamp: new Date().toISOString()
        };

        // Log failed authentication attempts
        if (url.includes('/auth/') && res.statusCode >= 400) {
          console.warn('Failed auth attempt:', logData);
        }

        // Log other security-relevant events
        if (res.statusCode === 429) {
          console.warn('Rate limit exceeded:', logData);
        }
      });
    }

    next();
  }
}

module.exports = SecurityUtils;